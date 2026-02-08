import { RecurringExpense, Expense, ExpenseSplit, Group, GroupMember, User } from '../models/index.js';
import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';

// Validation rules
export const createRecurringExpenseValidation = [
  body('description')
    .trim()
    .notEmpty().withMessage('Description is required'),
  body('amount')
    .isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  body('frequency')
    .isIn(['daily', 'weekly', 'biweekly', 'monthly', 'yearly']).withMessage('Invalid frequency'),
  body('startDate')
    .isISO8601().withMessage('Valid start date is required')
];

// Create a recurring expense
export async function createRecurringExpense(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { groupId } = req.params;
    const { description, amount, category, frequency, startDate, endDate, splitType, splitData } = req.body;
    const userId = req.user.id;

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const recurringExpense = await RecurringExpense.create({
      groupId,
      description,
      amount,
      category: category || 'Other',
      paidBy: userId,
      frequency,
      startDate,
      endDate: endDate || null,
      nextDueDate: startDate,
      splitType: splitType || 'equal',
      splitData: splitData || null,
      isActive: true,
      createdBy: userId
    });

    res.status(201).json({
      message: 'Recurring expense created successfully',
      recurringExpense
    });
  } catch (error) {
    console.error('Create recurring expense error:', error);
    res.status(500).json({ error: 'Failed to create recurring expense' });
  }
}

// Get all recurring expenses for a group
export async function getGroupRecurringExpenses(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const recurringExpenses = await RecurringExpense.findAll({
      where: { groupId },
      include: [
        {
          model: User,
          as: 'payer',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name']
        }
      ],
      order: [['nextDueDate', 'ASC']]
    });

    res.json({ recurringExpenses });
  } catch (error) {
    console.error('Get recurring expenses error:', error);
    res.status(500).json({ error: 'Failed to fetch recurring expenses' });
  }
}

// Update a recurring expense
export async function updateRecurringExpense(req, res) {
  try {
    const { id } = req.params;
    const { description, amount, category, frequency, endDate, splitType, splitData, isActive } = req.body;
    const userId = req.user.id;

    const recurringExpense = await RecurringExpense.findByPk(id);
    if (!recurringExpense) {
      return res.status(404).json({ error: 'Recurring expense not found' });
    }

    // Only creator or payer can update
    if (recurringExpense.createdBy !== userId && recurringExpense.paidBy !== userId) {
      return res.status(403).json({ error: 'Not authorized to update this recurring expense' });
    }

    await recurringExpense.update({
      description,
      amount,
      category,
      frequency,
      endDate,
      splitType,
      splitData,
      isActive
    });

    res.json({
      message: 'Recurring expense updated successfully',
      recurringExpense
    });
  } catch (error) {
    console.error('Update recurring expense error:', error);
    res.status(500).json({ error: 'Failed to update recurring expense' });
  }
}

// Delete a recurring expense
export async function deleteRecurringExpense(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const recurringExpense = await RecurringExpense.findByPk(id);
    if (!recurringExpense) {
      return res.status(404).json({ error: 'Recurring expense not found' });
    }

    // Only creator can delete
    if (recurringExpense.createdBy !== userId) {
      return res.status(403).json({ error: 'Only the creator can delete this recurring expense' });
    }

    await recurringExpense.destroy();

    res.json({ message: 'Recurring expense deleted successfully' });
  } catch (error) {
    console.error('Delete recurring expense error:', error);
    res.status(500).json({ error: 'Failed to delete recurring expense' });
  }
}

// Process due recurring expenses (to be called by a cron job or manually)
export async function processDueRecurringExpenses(req, res) {
  try {
    const today = new Date().toISOString().split('T')[0];

    const dueExpenses = await RecurringExpense.findAll({
      where: {
        isActive: true,
        nextDueDate: { [Op.lte]: today },
        [Op.or]: [
          { endDate: null },
          { endDate: { [Op.gte]: today } }
        ]
      },
      include: [{
        model: Group,
        as: 'group',
        include: [{
          model: User,
          as: 'members',
          attributes: ['id', 'name']
        }]
      }]
    });

    const createdExpenses = [];

    for (const recurring of dueExpenses) {
      // Create the expense
      const expense = await Expense.create({
        groupId: recurring.groupId,
        description: recurring.description,
        amount: recurring.amount,
        category: recurring.category,
        paidBy: recurring.paidBy,
        expenseDate: recurring.nextDueDate
      });

      // Create splits based on splitType
      const members = recurring.group.members;
      const amount = parseFloat(recurring.amount);

      if (recurring.splitType === 'equal') {
        const splitAmount = amount / members.length;
        for (const member of members) {
          await ExpenseSplit.create({
            expenseId: expense.id,
            userId: member.id,
            amountOwed: splitAmount,
            settled: false
          });
        }
      } else if (recurring.splitData) {
        // Custom or percentage splits
        for (const split of recurring.splitData) {
          let splitAmount = split.amount;
          if (recurring.splitType === 'percentage') {
            splitAmount = (parseFloat(split.amount) / 100) * amount;
          }
          await ExpenseSplit.create({
            expenseId: expense.id,
            userId: split.userId,
            amountOwed: splitAmount,
            settled: false
          });
        }
      }

      // Calculate next due date
      const nextDue = calculateNextDueDate(recurring.nextDueDate, recurring.frequency);
      await recurring.update({ nextDueDate: nextDue });

      createdExpenses.push(expense);
    }

    res.json({
      message: `Processed ${createdExpenses.length} recurring expenses`,
      expenses: createdExpenses
    });
  } catch (error) {
    console.error('Process recurring expenses error:', error);
    res.status(500).json({ error: 'Failed to process recurring expenses' });
  }
}

function calculateNextDueDate(currentDate, frequency) {
  const date = new Date(currentDate);

  switch (frequency) {
    case 'daily':
      date.setDate(date.getDate() + 1);
      break;
    case 'weekly':
      date.setDate(date.getDate() + 7);
      break;
    case 'biweekly':
      date.setDate(date.getDate() + 14);
      break;
    case 'monthly':
      date.setMonth(date.getMonth() + 1);
      break;
    case 'yearly':
      date.setFullYear(date.getFullYear() + 1);
      break;
  }

  return date.toISOString().split('T')[0];
}

export default {
  createRecurringExpenseValidation,
  createRecurringExpense,
  getGroupRecurringExpenses,
  updateRecurringExpense,
  deleteRecurringExpense,
  processDueRecurringExpenses
};

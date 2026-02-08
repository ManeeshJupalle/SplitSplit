import { Expense, ExpenseSplit, Group, GroupMember, User, ExpenseComment, ExpenseAttachment } from '../models/index.js';
import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';

// Validation rules
export const createExpenseValidation = [
  body('description')
    .trim()
    .notEmpty().withMessage('Description is required'),
  body('amount')
    .isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  body('category')
    .optional(),
  body('splits')
    .isArray({ min: 1 }).withMessage('At least one split is required'),
  body('splits.*.userId')
    .isInt().withMessage('User ID must be an integer'),
  body('splits.*.amount')
    .isFloat({ min: 0 }).withMessage('Split amount must be non-negative')
];

// Create expense (from receipt or manual)
export async function createExpense(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { groupId } = req.params;
    const { description, amount, category, paidBy, splits, expenseDate, receiptImageUrl, currency } = req.body;
    const currentUserId = req.user.id;

    // Check if user is member of group
    const isMember = await GroupMember.findOne({
      where: { groupId, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Validate splits sum equals amount
    const splitsTotal = splits.reduce((sum, split) => sum + parseFloat(split.amount), 0);
    if (Math.abs(splitsTotal - parseFloat(amount)) > 0.01) {
      return res.status(400).json({
        error: 'Sum of splits must equal total amount',
        splitsTotal,
        amount: parseFloat(amount)
      });
    }

    // Create expense
    const expense = await Expense.create({
      groupId,
      description,
      amount,
      category: category || 'Other',
      paidBy: paidBy || currentUserId,
      expenseDate: expenseDate || new Date(),
      receiptImageUrl,
      currency: currency || 'USD'
    });

    // Create splits
    const splitPromises = splits.map(split =>
      ExpenseSplit.create({
        expenseId: expense.id,
        userId: split.userId,
        amountOwed: split.amount,
        shares: split.shares || 1,
        settled: false
      })
    );

    await Promise.all(splitPromises);

    // Fetch expense with relations
    const expenseWithDetails = await Expense.findByPk(expense.id, {
      include: [
        {
          model: User,
          as: 'payer',
          attributes: ['id', 'name', 'phoneNumber']
        },
        {
          model: User,
          as: 'splitWith',
          attributes: ['id', 'name'],
          through: { attributes: ['amountOwed', 'settled'] }
        }
      ]
    });

    res.status(201).json({
      message: 'Expense created successfully',
      expense: expenseWithDetails
    });
  } catch (error) {
    console.error('Create expense error:', error);
    res.status(500).json({ error: 'Failed to create expense' });
  }
}

// Get expenses for a group (timeline view)
export async function getGroupExpenses(req, res) {
  try {
    const { groupId } = req.params;
    const { limit = 50, offset = 0, startDate, endDate } = req.query;
    const currentUserId = req.user.id;

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Build where clause for date filtering
    const whereClause = { groupId };
    if (startDate || endDate) {
      whereClause.expenseDate = {};
      if (startDate) whereClause.expenseDate[Op.gte] = startDate;
      if (endDate) whereClause.expenseDate[Op.lte] = endDate;
    }

    const expenses = await Expense.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'payer',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'splitWith',
          attributes: ['id', 'name'],
          through: { attributes: ['amountOwed', 'settled'] }
        }
      ],
      // Use portable ordering compatible with PostgreSQL/SQLite/MySQL.
      order: [
        ['expenseDate', 'DESC'],
        ['id', 'DESC']
      ],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    // Format expenses with user involvement
    const formattedExpenses = expenses.map(expense => {
      const expenseData = expense.toJSON();
      const userSplit = expenseData.splitWith.find(u => u.id === currentUserId);

      let involvement = 'not_involved';
      if (expense.paidBy === currentUserId && userSplit) {
        involvement = 'you_paid_and_owe'; // Rare case
      } else if (expense.paidBy === currentUserId) {
        involvement = 'you_lent';
      } else if (userSplit) {
        involvement = 'you_borrowed';
      }

      return {
        ...expenseData,
        yourInvolvement: involvement,
        yourAmount: userSplit?.ExpenseSplit?.amountOwed || 0
      };
    });

    res.json({ expenses: formattedExpenses });
  } catch (error) {
    console.error('Get group expenses error:', error);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
}

// Get single expense details
export async function getExpenseDetails(req, res) {
  try {
    const { id } = req.params;
    const currentUserId = req.user.id;

    const expense = await Expense.findByPk(id, {
      include: [
        {
          model: User,
          as: 'payer',
          attributes: ['id', 'name', 'phoneNumber']
        },
        {
          model: User,
          as: 'splitWith',
          attributes: ['id', 'name'],
          through: { attributes: ['amountOwed', 'settled', 'settledAt'] }
        },
        {
          model: Group,
          as: 'group',
          attributes: ['id', 'name']
        }
      ]
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    // Check if user is member of group
    const isMember = await GroupMember.findOne({
      where: { groupId: expense.groupId, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    res.json({ expense });
  } catch (error) {
    console.error('Get expense details error:', error);
    res.status(500).json({ error: 'Failed to fetch expense details' });
  }
}

// Update expense
export async function updateExpense(req, res) {
  try {
    const { id } = req.params;
    const { description, amount, category, expenseDate } = req.body;
    const currentUserId = req.user.id;

    const expense = await Expense.findByPk(id);

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    // Only the person who paid can update
    if (expense.paidBy !== currentUserId) {
      return res.status(403).json({ error: 'Only the payer can update this expense' });
    }

    await expense.update({
      description,
      amount,
      category,
      expenseDate
    });

    res.json({
      message: 'Expense updated successfully',
      expense
    });
  } catch (error) {
    console.error('Update expense error:', error);
    res.status(500).json({ error: 'Failed to update expense' });
  }
}

// Delete expense
export async function deleteExpense(req, res) {
  try {
    const { id } = req.params;
    const currentUserId = req.user.id;

    const expense = await Expense.findByPk(id);

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    // Only the person who paid can delete
    if (expense.paidBy !== currentUserId) {
      return res.status(403).json({ error: 'Only the payer can delete this expense' });
    }

    // Delete related records first (cascade delete)
    await ExpenseSplit.destroy({ where: { expenseId: id } });
    await ExpenseComment.destroy({ where: { expenseId: id } });
    await ExpenseAttachment.destroy({ where: { expenseId: id } });

    await expense.destroy();

    res.json({ message: 'Expense deleted successfully' });
  } catch (error) {
    console.error('Delete expense error:', error);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
}

// Get group balances (who owes whom)
export async function getGroupBalances(req, res) {
  try {
    const { groupId } = req.params;
    const currentUserId = req.user.id;

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get all group members
    const groupMembers = await GroupMember.findAll({
      where: { groupId },
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'name']
      }]
    });

    // Get all expenses in group
    const expenses = await Expense.findAll({
      where: { groupId },
      include: [{
        model: ExpenseSplit,
        as: 'splits'
      }]
    });

    // Calculate per-user balances
    // Positive = user is owed money, Negative = user owes money
    const userBalances = {};

    // Initialize all members with 0 balance
    groupMembers.forEach(member => {
      userBalances[member.userId] = {
        userId: member.userId,
        userName: member.user.name,
        balance: 0
      };
    });

    // Calculate balances from expenses
    expenses.forEach(expense => {
      const payerId = expense.paidBy;
      const totalAmount = parseFloat(expense.amount);

      // Payer is owed by others
      if (userBalances[payerId]) {
        userBalances[payerId].balance += totalAmount;
      }

      // Each split reduces the payer's owed amount
      expense.splits.forEach(split => {
        const owerId = split.userId;
        const owedAmount = parseFloat(split.amountOwed);

        if (userBalances[owerId]) {
          userBalances[owerId].balance -= owedAmount;
        }
      });
    });

    // Convert to array
    const balances = Object.values(userBalances).map(b => ({
      userId: b.userId,
      userName: b.userName,
      balance: parseFloat(b.balance.toFixed(2))
    }));

    res.json({ balances });
  } catch (error) {
    console.error('Get group balances error:', error);
    res.status(500).json({ error: 'Failed to calculate balances' });
  }
}

// Get expenses for a specific user in a group
export async function getUserExpensesInGroup(req, res) {
  try {
    const { groupId, userId } = req.params;
    const currentUserId = req.user.id;

    // Check if current user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get expense IDs where user has a split (parameterized query to prevent SQL injection)
    const userSplits = await ExpenseSplit.findAll({
      where: { userId: parseInt(userId) },
      attributes: ['expenseId']
    });
    const splitExpenseIds = userSplits.map(s => s.expenseId);

    // Get expenses where user paid OR has a split
    const expenses = await Expense.findAll({
      where: {
        groupId,
        [Op.or]: [
          { paidBy: parseInt(userId) },
          ...(splitExpenseIds.length > 0 ? [{ id: { [Op.in]: splitExpenseIds } }] : [])
        ]
      },
      include: [
        {
          model: User,
          as: 'payer',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'splitWith',
          attributes: ['id', 'name'],
          through: { attributes: ['amountOwed', 'settled'] }
        }
      ],
      order: [['expenseDate', 'DESC']]
    });

    res.json({ expenses });
  } catch (error) {
    console.error('Get user expenses error:', error);
    res.status(500).json({ error: 'Failed to fetch user expenses' });
  }
}

export default {
  createExpense,
  getGroupExpenses,
  getExpenseDetails,
  updateExpense,
  deleteExpense,
  getGroupBalances,
  getUserExpensesInGroup
};

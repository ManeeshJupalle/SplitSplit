import { Expense, ExpenseSplit, User } from '../models/index.js';
import { body, validationResult } from 'express-validator';
import sequelize from '../config/database.js';

// Validation rules for friend expenses
export const createFriendExpenseValidation = [
  body('description')
    .trim()
    .notEmpty().withMessage('Description is required'),
  body('amount')
    .isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  body('category')
    .optional(),
  body('friendId')
    .isInt().withMessage('Friend ID must be an integer'),
  body('splitType')
    .isIn(['equal', 'custom']).withMessage('Split type must be either equal or custom'),
  body('yourAmount')
    .if(body('splitType').equals('custom'))
    .isFloat({ min: 0.01 }).withMessage('Your amount must be greater than 0'),
  body('friendAmount')
    .if(body('splitType').equals('custom'))
    .isFloat({ min: 0.01 }).withMessage('Friend amount must be greater than 0')
];

// Create friend-to-friend expense
export async function createFriendExpense(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { description, amount, category, friendId, splitType, yourAmount, friendAmount, expenseDate, receiptImageUrl, currency } = req.body;
    const currentUserId = req.user.id;

    // Verify friend exists
    const friend = await User.findByPk(friendId);
    if (!friend) {
      return res.status(404).json({ error: 'Friend not found' });
    }

    // Calculate splits based on split type
    let userSplitAmount, friendSplitAmount;

    if (splitType === 'equal') {
      const splitAmount = parseFloat(amount) / 2;
      userSplitAmount = splitAmount;
      friendSplitAmount = splitAmount;
    } else {
      userSplitAmount = parseFloat(yourAmount);
      friendSplitAmount = parseFloat(friendAmount);

      // Validate custom splits sum equals amount
      const splitsTotal = userSplitAmount + friendSplitAmount;
      if (Math.abs(splitsTotal - parseFloat(amount)) > 0.01) {
        return res.status(400).json({
          error: 'Sum of splits must equal total amount',
          splitsTotal,
          amount: parseFloat(amount)
        });
      }
    }

    // Create expense with null groupId (friend-to-friend expense)
    const expense = await Expense.create({
      groupId: null,
      description,
      amount,
      category: category || 'Other',
      paidBy: currentUserId,
      expenseDate: expenseDate || new Date(),
      receiptImageUrl,
      currency: currency || 'USD'
    });

    // Create splits for both users
    await ExpenseSplit.create({
      expenseId: expense.id,
      userId: currentUserId,
      amountOwed: userSplitAmount,
      shares: 1,
      settled: false
    });

    await ExpenseSplit.create({
      expenseId: expense.id,
      userId: friendId,
      amountOwed: friendSplitAmount,
      shares: 1,
      settled: false
    });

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
      message: 'Friend expense created successfully',
      expense: expenseWithDetails
    });
  } catch (error) {
    console.error('Create friend expense error:', error);
    res.status(500).json({ error: 'Failed to create friend expense' });
  }
}

// Get all friend-to-friend expenses for the current user
export async function getFriendExpenses(req, res) {
  try {
    const currentUserId = req.user.id;
    const { friendId, limit = 50, offset = 0 } = req.query;

    // Build where clause
    const whereClause = {
      groupId: null // Only friend-to-friend expenses
    };

    // Get expense IDs where current user has a split
    const userSplits = await ExpenseSplit.findAll({
      where: { userId: currentUserId },
      attributes: ['expenseId']
    });
    const splitExpenseIds = userSplits.map(s => s.expenseId);

    // Get expenses where user paid OR has a split
    const expenses = await Expense.findAll({
      where: {
        ...whereClause,
        [sequelize.Sequelize.Op.or]: [
          { paidBy: currentUserId },
          ...(splitExpenseIds.length > 0 ? [{ id: { [sequelize.Sequelize.Op.in]: splitExpenseIds } }] : [])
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
      order: [[sequelize.literal('`Expense`.`expense_date`'), 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    // Filter by friend if friendId is provided
    let filteredExpenses = expenses;
    if (friendId) {
      filteredExpenses = expenses.filter(expense => {
        const involvedUserIds = expense.splitWith.map(u => u.id);
        involvedUserIds.push(expense.paidBy);
        return involvedUserIds.includes(parseInt(friendId)) && involvedUserIds.includes(currentUserId);
      });
    }

    // Format expenses with user involvement
    const formattedExpenses = filteredExpenses.map(expense => {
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
    console.error('Get friend expenses error:', error);
    res.status(500).json({ error: 'Failed to fetch friend expenses' });
  }
}

// Get balances with a specific friend
export async function getFriendBalance(req, res) {
  try {
    const { friendId } = req.params;
    const currentUserId = req.user.id;

    // Verify friend exists
    const friend = await User.findByPk(friendId);
    if (!friend) {
      return res.status(404).json({ error: 'Friend not found' });
    }

    // Get all friend-to-friend expenses involving both users
    const userSplits = await ExpenseSplit.findAll({
      where: {
        [sequelize.Sequelize.Op.or]: [
          { userId: currentUserId },
          { userId: friendId }
        ]
      },
      attributes: ['expenseId']
    });

    const expenseIds = [...new Set(userSplits.map(s => s.expenseId))];

    const expenses = await Expense.findAll({
      where: {
        id: { [sequelize.Sequelize.Op.in]: expenseIds },
        groupId: null // Only friend-to-friend expenses
      },
      include: [{
        model: ExpenseSplit,
        as: 'splits'
      }]
    });

    // Filter expenses to only those involving both users
    const relevantExpenses = expenses.filter(expense => {
      const involvedUserIds = expense.splits.map(s => s.userId);
      return involvedUserIds.includes(currentUserId) && involvedUserIds.includes(parseInt(friendId));
    });

    // Calculate balance: positive means friend owes you, negative means you owe friend
    let yourBalance = 0;

    relevantExpenses.forEach(expense => {
      const payerId = expense.paidBy;
      const totalAmount = parseFloat(expense.amount);

      if (payerId === currentUserId) {
        // You paid - friend owes you their share
        const friendSplit = expense.splits.find(s => s.userId === parseInt(friendId));
        if (friendSplit) {
          yourBalance += parseFloat(friendSplit.amountOwed);
        }
        // Subtract your own share
        const yourSplit = expense.splits.find(s => s.userId === currentUserId);
        if (yourSplit) {
          yourBalance -= parseFloat(yourSplit.amountOwed);
        }
      } else if (payerId === parseInt(friendId)) {
        // Friend paid - you owe friend your share
        const yourSplit = expense.splits.find(s => s.userId === currentUserId);
        if (yourSplit) {
          yourBalance -= parseFloat(yourSplit.amountOwed);
        }
        // Add friend's share
        const friendSplit = expense.splits.find(s => s.userId === parseInt(friendId));
        if (friendSplit) {
          yourBalance += parseFloat(friendSplit.amountOwed);
        }
      }
    });

    res.json({
      friendId: parseInt(friendId),
      friendName: friend.name,
      balance: parseFloat(yourBalance.toFixed(2)),
      expenseCount: relevantExpenses.length
    });
  } catch (error) {
    console.error('Get friend balance error:', error);
    res.status(500).json({ error: 'Failed to calculate friend balance' });
  }
}

// Get all friends (users with whom you have expenses)
export async function getFriends(req, res) {
  try {
    const currentUserId = req.user.id;

    // Get all friend-to-friend expenses
    const userSplits = await ExpenseSplit.findAll({
      where: { userId: currentUserId },
      attributes: ['expenseId']
    });
    const splitExpenseIds = userSplits.map(s => s.expenseId);

    const expenses = await Expense.findAll({
      where: {
        groupId: null,
        [sequelize.Sequelize.Op.or]: [
          { paidBy: currentUserId },
          ...(splitExpenseIds.length > 0 ? [{ id: { [sequelize.Sequelize.Op.in]: splitExpenseIds } }] : [])
        ]
      },
      include: [{
        model: ExpenseSplit,
        as: 'splits',
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'phoneNumber']
        }]
      }]
    });

    // Extract unique friends
    const friendsMap = new Map();

    expenses.forEach(expense => {
      expense.splits.forEach(split => {
        if (split.userId !== currentUserId) {
          if (!friendsMap.has(split.userId)) {
            friendsMap.set(split.userId, {
              id: split.user.id,
              name: split.user.name,
              phoneNumber: split.user.phoneNumber,
              balance: 0,
              expenseCount: 0
            });
          }
        }
      });
    });

    // Calculate balances for each friend
    const friends = Array.from(friendsMap.values());

    for (const friend of friends) {
      // Calculate balance with this friend
      const friendExpenses = expenses.filter(expense => {
        const involvedUserIds = expense.splits.map(s => s.userId);
        return involvedUserIds.includes(friend.id);
      });

      friend.expenseCount = friendExpenses.length;

      let balance = 0;
      friendExpenses.forEach(expense => {
        const payerId = expense.paidBy;

        if (payerId === currentUserId) {
          // You paid - friend owes you
          const friendSplit = expense.splits.find(s => s.userId === friend.id);
          if (friendSplit) {
            balance += parseFloat(friendSplit.amountOwed);
          }
          // Subtract your own share
          const yourSplit = expense.splits.find(s => s.userId === currentUserId);
          if (yourSplit) {
            balance -= parseFloat(yourSplit.amountOwed);
          }
        } else if (payerId === friend.id) {
          // Friend paid - you owe friend
          const yourSplit = expense.splits.find(s => s.userId === currentUserId);
          if (yourSplit) {
            balance -= parseFloat(yourSplit.amountOwed);
          }
          // Add friend's share
          const friendSplit = expense.splits.find(s => s.userId === friend.id);
          if (friendSplit) {
            balance += parseFloat(friendSplit.amountOwed);
          }
        }
      });

      friend.balance = parseFloat(balance.toFixed(2));
    }

    res.json({ friends });
  } catch (error) {
    console.error('Get friends error:', error);
    res.status(500).json({ error: 'Failed to fetch friends' });
  }
}

export default {
  createFriendExpense,
  getFriendExpenses,
  getFriendBalance,
  getFriends
};

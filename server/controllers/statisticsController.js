import { Expense, ExpenseSplit, Group, GroupMember, User } from '../models/index.js';
import { Op } from 'sequelize';
import sequelize from '../config/database.js';

// Get group statistics
export async function getGroupStatistics(req, res) {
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

    // Get all expenses for the group
    const expenses = await Expense.findAll({
      where: { groupId },
      include: [{
        model: User,
        as: 'payer',
        attributes: ['id', 'name']
      }],
      order: [['expenseDate', 'ASC']]
    });

    // Calculate statistics
    const totalExpenses = expenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
    const expenseCount = expenses.length;
    const averageExpense = expenseCount > 0 ? totalExpenses / expenseCount : 0;

    // Category breakdown
    const categoryBreakdown = {};
    expenses.forEach(exp => {
      const cat = exp.category || 'Other';
      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = { count: 0, total: 0 };
      }
      categoryBreakdown[cat].count += 1;
      categoryBreakdown[cat].total += parseFloat(exp.amount);
    });

    // Convert to array for charts
    const categoryStats = Object.entries(categoryBreakdown).map(([name, data]) => ({
      name,
      count: data.count,
      total: parseFloat(data.total.toFixed(2)),
      percentage: totalExpenses > 0 ? parseFloat(((data.total / totalExpenses) * 100).toFixed(1)) : 0
    })).sort((a, b) => b.total - a.total);

    // Monthly trend (last 12 months)
    const monthlyTrend = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const monthExpenses = expenses.filter(exp => {
        const expDate = new Date(exp.expenseDate);
        return expDate >= month && expDate <= monthEnd;
      });

      const monthTotal = monthExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);

      monthlyTrend.push({
        month: month.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
        total: parseFloat(monthTotal.toFixed(2)),
        count: monthExpenses.length
      });
    }

    // Top spenders
    const spenderTotals = {};
    expenses.forEach(exp => {
      const payerId = exp.paidBy;
      const payerName = exp.payer?.name || 'Unknown';
      if (!spenderTotals[payerId]) {
        spenderTotals[payerId] = { userId: payerId, name: payerName, total: 0, count: 0 };
      }
      spenderTotals[payerId].total += parseFloat(exp.amount);
      spenderTotals[payerId].count += 1;
    });

    const topSpenders = Object.values(spenderTotals)
      .map(s => ({ ...s, total: parseFloat(s.total.toFixed(2)) }))
      .sort((a, b) => b.total - a.total);

    // Day of week distribution
    const dayOfWeek = [0, 0, 0, 0, 0, 0, 0]; // Sun-Sat
    expenses.forEach(exp => {
      const day = new Date(exp.expenseDate).getDay();
      dayOfWeek[day] += parseFloat(exp.amount);
    });

    const daysOfWeekStats = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => ({
      day,
      total: parseFloat(dayOfWeek[idx].toFixed(2))
    }));

    // Recent expenses (last 5)
    const recentExpenses = expenses.slice(-5).reverse().map(exp => ({
      id: exp.id,
      description: exp.description,
      amount: parseFloat(exp.amount),
      category: exp.category,
      date: exp.expenseDate,
      payer: exp.payer?.name
    }));

    // Largest expense
    const largestExpense = expenses.length > 0
      ? expenses.reduce((max, exp) => parseFloat(exp.amount) > parseFloat(max.amount) ? exp : max)
      : null;

    res.json({
      summary: {
        totalExpenses: parseFloat(totalExpenses.toFixed(2)),
        expenseCount,
        averageExpense: parseFloat(averageExpense.toFixed(2)),
        largestExpense: largestExpense ? {
          description: largestExpense.description,
          amount: parseFloat(largestExpense.amount),
          date: largestExpense.expenseDate
        } : null
      },
      categoryStats,
      monthlyTrend,
      topSpenders,
      daysOfWeekStats,
      recentExpenses
    });
  } catch (error) {
    console.error('Get group statistics error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
}

// Get user statistics across all groups
export async function getUserStatistics(req, res) {
  try {
    const currentUserId = req.user.id;

    // Get all groups user is member of
    const memberships = await GroupMember.findAll({
      where: { userId: currentUserId },
      include: [{ model: Group, as: 'group' }]
    });

    const groupIds = memberships.map(m => m.groupId);

    // Get all expenses user paid for
    const paidExpenses = await Expense.findAll({
      where: {
        groupId: { [Op.in]: groupIds },
        paidBy: currentUserId
      }
    });

    // Get all splits where user owes
    const userSplits = await ExpenseSplit.findAll({
      where: { userId: currentUserId },
      include: [{
        model: Expense,
        as: 'expense',
        where: { groupId: { [Op.in]: groupIds } }
      }]
    });

    const totalPaid = paidExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
    const totalOwed = userSplits.reduce((sum, split) => sum + parseFloat(split.amountOwed), 0);

    // Category breakdown for user
    const categoryBreakdown = {};
    paidExpenses.forEach(exp => {
      const cat = exp.category || 'Other';
      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = { total: 0, count: 0 };
      }
      categoryBreakdown[cat].total += parseFloat(exp.amount);
      categoryBreakdown[cat].count += 1;
    });

    const categoryStats = Object.entries(categoryBreakdown).map(([name, data]) => ({
      name,
      total: parseFloat(data.total.toFixed(2)),
      count: data.count,
      percentage: totalPaid > 0 ? parseFloat(((data.total / totalPaid) * 100).toFixed(1)) : 0
    })).sort((a, b) => b.total - a.total);

    // Monthly spending
    const monthlySpending = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const monthExpenses = paidExpenses.filter(exp => {
        const expDate = new Date(exp.expenseDate);
        return expDate >= month && expDate <= monthEnd;
      });

      const monthTotal = monthExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);

      monthlySpending.push({
        month: month.toLocaleDateString('en-US', { month: 'short' }),
        total: parseFloat(monthTotal.toFixed(2))
      });
    }

    // Per-group stats
    const groupStats = memberships.map(m => {
      const groupExpenses = paidExpenses.filter(exp => exp.groupId === m.groupId);
      const groupTotal = groupExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
      return {
        groupId: m.groupId,
        groupName: m.group?.name || 'Unknown',
        totalPaid: parseFloat(groupTotal.toFixed(2)),
        expenseCount: groupExpenses.length
      };
    }).sort((a, b) => b.totalPaid - a.totalPaid);

    res.json({
      summary: {
        totalPaid: parseFloat(totalPaid.toFixed(2)),
        totalOwed: parseFloat(totalOwed.toFixed(2)),
        netPosition: parseFloat((totalPaid - totalOwed).toFixed(2)),
        expenseCount: paidExpenses.length,
        groupCount: memberships.length
      },
      categoryStats,
      monthlySpending,
      groupStats
    });
  } catch (error) {
    console.error('Get user statistics error:', error);
    res.status(500).json({ error: 'Failed to fetch user statistics' });
  }
}

export default {
  getGroupStatistics,
  getUserStatistics
};

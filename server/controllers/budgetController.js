import { Budget, Expense, GroupMember, User, Group } from '../models/index.js';
import { Op } from 'sequelize';

// Create a new budget
export async function createBudget(req, res) {
  try {
    const { groupId } = req.params;
    const { category, budgetAmount, period, startDate, endDate, alertThreshold } = req.body;
    const userId = req.user.id;

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Check if budget already exists for this category/period
    const existingBudget = await Budget.findOne({
      where: {
        groupId,
        category: category || null,
        isActive: true
      }
    });

    if (existingBudget) {
      return res.status(400).json({
        error: category
          ? `A budget already exists for category "${category}"`
          : 'An overall budget already exists for this group'
      });
    }

    const budget = await Budget.create({
      groupId,
      category: category || null,
      budgetAmount,
      period: period || 'monthly',
      startDate: startDate || new Date(),
      endDate: endDate || null,
      alertThreshold: alertThreshold || 80,
      createdBy: userId,
      isActive: true
    });

    res.status(201).json({
      message: 'Budget created successfully',
      budget
    });
  } catch (error) {
    console.error('Create budget error:', error);
    res.status(500).json({ error: 'Failed to create budget' });
  }
}

// Get all budgets for a group
export async function getGroupBudgets(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const budgets = await Budget.findAll({
      where: { groupId, isActive: true },
      include: [{
        model: User,
        as: 'creator',
        attributes: ['id', 'name']
      }],
      order: [['created_at', 'DESC']]
    });

    // Calculate spending for each budget
    const budgetsWithSpending = await Promise.all(budgets.map(async (budget) => {
      const spending = await calculateBudgetSpending(groupId, budget);
      return {
        ...budget.toJSON(),
        spent: spending.spent,
        remaining: spending.remaining,
        percentUsed: spending.percentUsed,
        isOverBudget: spending.isOverBudget,
        isNearLimit: spending.isNearLimit
      };
    }));

    res.json({ budgets: budgetsWithSpending });
  } catch (error) {
    console.error('Get group budgets error:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
}

// Calculate budget spending
async function calculateBudgetSpending(groupId, budget) {
  const { period, startDate, category, budgetAmount, alertThreshold } = budget;

  // Calculate period range
  const now = new Date();
  let periodStart = new Date(startDate);
  let periodEnd = new Date();

  // Adjust period based on type
  if (period === 'weekly') {
    const weeksSince = Math.floor((now - periodStart) / (7 * 24 * 60 * 60 * 1000));
    periodStart = new Date(periodStart.getTime() + weeksSince * 7 * 24 * 60 * 60 * 1000);
    periodEnd = new Date(periodStart.getTime() + 7 * 24 * 60 * 60 * 1000);
  } else if (period === 'monthly') {
    periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } else if (period === 'yearly') {
    periodStart = new Date(now.getFullYear(), 0, 1);
    periodEnd = new Date(now.getFullYear(), 11, 31);
  }

  // Query expenses
  const whereClause = {
    groupId,
    expenseDate: {
      [Op.between]: [periodStart, periodEnd]
    }
  };

  if (category) {
    whereClause.category = category;
  }

  const expenses = await Expense.findAll({ where: whereClause });
  const spent = expenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);
  const remaining = Math.max(0, parseFloat(budgetAmount) - spent);
  const percentUsed = parseFloat(budgetAmount) > 0
    ? Math.round((spent / parseFloat(budgetAmount)) * 100)
    : 0;

  return {
    spent: parseFloat(spent.toFixed(2)),
    remaining: parseFloat(remaining.toFixed(2)),
    percentUsed,
    isOverBudget: percentUsed > 100,
    isNearLimit: percentUsed >= alertThreshold && percentUsed <= 100,
    periodStart,
    periodEnd
  };
}

// Update a budget
export async function updateBudget(req, res) {
  try {
    const { budgetId } = req.params;
    const { budgetAmount, period, endDate, alertThreshold, isActive } = req.body;
    const userId = req.user.id;

    const budget = await Budget.findByPk(budgetId);

    if (!budget) {
      return res.status(404).json({ error: 'Budget not found' });
    }

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId: budget.groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Update fields
    if (budgetAmount !== undefined) budget.budgetAmount = budgetAmount;
    if (period !== undefined) budget.period = period;
    if (endDate !== undefined) budget.endDate = endDate;
    if (alertThreshold !== undefined) budget.alertThreshold = alertThreshold;
    if (isActive !== undefined) budget.isActive = isActive;

    await budget.save();

    res.json({
      message: 'Budget updated successfully',
      budget
    });
  } catch (error) {
    console.error('Update budget error:', error);
    res.status(500).json({ error: 'Failed to update budget' });
  }
}

// Delete a budget
export async function deleteBudget(req, res) {
  try {
    const { budgetId } = req.params;
    const userId = req.user.id;

    const budget = await Budget.findByPk(budgetId);

    if (!budget) {
      return res.status(404).json({ error: 'Budget not found' });
    }

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId: budget.groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    await budget.destroy();

    res.json({ message: 'Budget deleted successfully' });
  } catch (error) {
    console.error('Delete budget error:', error);
    res.status(500).json({ error: 'Failed to delete budget' });
  }
}

// Get budget alerts (budgets near or over limit)
export async function getBudgetAlerts(req, res) {
  try {
    const userId = req.user.id;

    // Get all groups user is member of
    const memberships = await GroupMember.findAll({
      where: { userId },
      include: [{ model: Group, as: 'group' }]
    });

    const groupIds = memberships.map(m => m.groupId);

    // Get all active budgets for these groups
    const budgets = await Budget.findAll({
      where: {
        groupId: { [Op.in]: groupIds },
        isActive: true
      },
      include: [{
        model: Group,
        as: 'group',
        attributes: ['id', 'name']
      }]
    });

    // Check each budget
    const alerts = [];
    for (const budget of budgets) {
      const spending = await calculateBudgetSpending(budget.groupId, budget);

      if (spending.isOverBudget || spending.isNearLimit) {
        alerts.push({
          budgetId: budget.id,
          groupId: budget.groupId,
          groupName: budget.group?.name,
          category: budget.category || 'Overall',
          budgetAmount: parseFloat(budget.budgetAmount),
          spent: spending.spent,
          percentUsed: spending.percentUsed,
          isOverBudget: spending.isOverBudget,
          alertType: spending.isOverBudget ? 'over' : 'warning'
        });
      }
    }

    res.json({ alerts });
  } catch (error) {
    console.error('Get budget alerts error:', error);
    res.status(500).json({ error: 'Failed to fetch budget alerts' });
  }
}

// Check budget impact before adding an expense
export async function checkBudgetImpact(req, res) {
  try {
    const { groupId } = req.params;
    const { amount, category } = req.body;
    const userId = req.user.id;

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Valid amount is required' });
    }

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get relevant budgets
    const budgets = await Budget.findAll({
      where: {
        groupId,
        isActive: true,
        [Op.or]: [
          { category: null }, // Overall budget
          { category: category || null } // Category-specific budget
        ]
      }
    });

    const impacts = [];
    const expenseAmount = parseFloat(amount);

    for (const budget of budgets) {
      const currentSpending = await calculateBudgetSpending(groupId, budget);
      const projectedSpent = currentSpending.spent + expenseAmount;
      const projectedPercent = parseFloat(budget.budgetAmount) > 0
        ? Math.round((projectedSpent / parseFloat(budget.budgetAmount)) * 100)
        : 0;

      const willExceed = projectedPercent > 100;
      const willTriggerWarning = projectedPercent >= budget.alertThreshold && currentSpending.percentUsed < budget.alertThreshold;

      if (willExceed || willTriggerWarning) {
        impacts.push({
          budgetId: budget.id,
          category: budget.category || 'Overall',
          budgetAmount: parseFloat(budget.budgetAmount),
          currentSpent: currentSpending.spent,
          projectedSpent: parseFloat(projectedSpent.toFixed(2)),
          currentPercent: currentSpending.percentUsed,
          projectedPercent,
          willExceed,
          willTriggerWarning,
          remaining: parseFloat((parseFloat(budget.budgetAmount) - currentSpending.spent).toFixed(2)),
          message: willExceed
            ? `This expense will exceed your ${budget.category || 'overall'} budget by $${(projectedSpent - parseFloat(budget.budgetAmount)).toFixed(2)}`
            : `This expense will put you at ${projectedPercent}% of your ${budget.category || 'overall'} budget`
        });
      }
    }

    res.json({
      hasImpact: impacts.length > 0,
      impacts
    });
  } catch (error) {
    console.error('Check budget impact error:', error);
    res.status(500).json({ error: 'Failed to check budget impact' });
  }
}

// Get weekly digest data for a user
export async function getWeeklyDigest(req, res) {
  try {
    const userId = req.user.id;

    // Get all groups user is member of
    const memberships = await GroupMember.findAll({
      where: { userId },
      include: [{ model: Group, as: 'group' }]
    });

    const groupIds = memberships.map(m => m.groupId);
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Get expenses from last week
    const recentExpenses = await Expense.findAll({
      where: {
        groupId: { [Op.in]: groupIds },
        created_at: { [Op.gte]: oneWeekAgo },
        status: { [Op.ne]: 'deleted' }
      },
      include: [
        { model: Group, as: 'group', attributes: ['id', 'name'] },
        { model: User, as: 'payer', attributes: ['id', 'name'] }
      ]
    });

    // Calculate totals by group
    const groupTotals = {};
    const categoryTotals = {};

    for (const expense of recentExpenses) {
      const groupId = expense.groupId;
      const category = expense.category || 'Other';
      const amount = parseFloat(expense.amount);

      if (!groupTotals[groupId]) {
        groupTotals[groupId] = {
          groupId,
          groupName: expense.group?.name || 'Unknown',
          total: 0,
          count: 0
        };
      }
      groupTotals[groupId].total += amount;
      groupTotals[groupId].count++;

      if (!categoryTotals[category]) {
        categoryTotals[category] = 0;
      }
      categoryTotals[category] += amount;
    }

    // Get budget alerts
    const budgets = await Budget.findAll({
      where: {
        groupId: { [Op.in]: groupIds },
        isActive: true
      },
      include: [{ model: Group, as: 'group', attributes: ['id', 'name'] }]
    });

    const budgetStatus = [];
    for (const budget of budgets) {
      const spending = await calculateBudgetSpending(budget.groupId, budget);
      budgetStatus.push({
        groupId: budget.groupId,
        groupName: budget.group?.name,
        category: budget.category || 'Overall',
        budgetAmount: parseFloat(budget.budgetAmount),
        spent: spending.spent,
        percentUsed: spending.percentUsed,
        status: spending.isOverBudget ? 'over' : spending.isNearLimit ? 'warning' : 'ok'
      });
    }

    const totalSpentThisWeek = recentExpenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);

    res.json({
      period: {
        start: oneWeekAgo.toISOString(),
        end: new Date().toISOString()
      },
      summary: {
        totalSpent: parseFloat(totalSpentThisWeek.toFixed(2)),
        expenseCount: recentExpenses.length,
        groupCount: Object.keys(groupTotals).length
      },
      byGroup: Object.values(groupTotals).map(g => ({
        ...g,
        total: parseFloat(g.total.toFixed(2))
      })),
      byCategory: Object.entries(categoryTotals).map(([category, total]) => ({
        category,
        total: parseFloat(total.toFixed(2))
      })).sort((a, b) => b.total - a.total),
      budgetStatus: budgetStatus.filter(b => b.status !== 'ok')
    });
  } catch (error) {
    console.error('Get weekly digest error:', error);
    res.status(500).json({ error: 'Failed to generate weekly digest' });
  }
}

export default {
  createBudget,
  getGroupBudgets,
  updateBudget,
  deleteBudget,
  getBudgetAlerts,
  checkBudgetImpact,
  getWeeklyDigest
};

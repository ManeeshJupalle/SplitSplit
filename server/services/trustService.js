import { Expense, ExpenseHistory, Group, GroupMember, User } from '../models/index.js';
import { Op } from 'sequelize';

// Threshold for requiring approval (can be configured per group)
const DEFAULT_APPROVAL_THRESHOLD = 500; // $500

/**
 * Check if a user has permission for an action in a group
 */
export async function checkPermission(userId, groupId, requiredRole = 'member') {
  const membership = await GroupMember.findOne({
    where: { groupId, userId }
  });

  if (!membership) {
    return { allowed: false, reason: 'Not a member of this group' };
  }

  const roleHierarchy = { owner: 3, admin: 2, member: 1 };
  const userLevel = roleHierarchy[membership.role] || 0;
  const requiredLevel = roleHierarchy[requiredRole] || 0;

  if (userLevel >= requiredLevel) {
    return { allowed: true, role: membership.role };
  }

  return { allowed: false, reason: `Requires ${requiredRole} role or higher` };
}

/**
 * Check if an expense requires approval based on amount and group settings
 */
export async function checkApprovalRequired(groupId, amount) {
  // For now, use default threshold. In future, this could be a group setting
  const threshold = DEFAULT_APPROVAL_THRESHOLD;
  
  return {
    required: amount >= threshold,
    threshold,
    reason: amount >= threshold 
      ? `Amount ($${amount}) exceeds approval threshold ($${threshold})`
      : null
  };
}

/**
 * Detect if an expense is an outlier compared to group history
 */
export async function detectOutlier(groupId, amount, category) {
  try {
    // Get historical expenses for this group
    const expenses = await Expense.findAll({
      where: {
        groupId,
        status: 'active',
        created_at: {
          [Op.gte]: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) // Last 90 days
        }
      },
      attributes: ['amount', 'category']
    });

    if (expenses.length < 5) {
      // Not enough data for outlier detection
      return { isOutlier: false, reason: 'Insufficient data for comparison' };
    }

    // Calculate statistics for all expenses
    const amounts = expenses.map(e => parseFloat(e.amount));
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const stdDev = Math.sqrt(
      amounts.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / amounts.length
    );

    // Check if amount is more than 2 standard deviations from mean
    const zScore = (amount - mean) / (stdDev || 1);
    const isAmountOutlier = Math.abs(zScore) > 2;

    // Also check category-specific stats
    const categoryExpenses = expenses.filter(e => e.category === category);
    let isCategoryOutlier = false;
    let categoryMean = 0;

    if (categoryExpenses.length >= 3) {
      const categoryAmounts = categoryExpenses.map(e => parseFloat(e.amount));
      categoryMean = categoryAmounts.reduce((a, b) => a + b, 0) / categoryAmounts.length;
      const categoryStdDev = Math.sqrt(
        categoryAmounts.reduce((sum, val) => sum + Math.pow(val - categoryMean, 2), 0) / categoryAmounts.length
      );
      const categoryZScore = (amount - categoryMean) / (categoryStdDev || 1);
      isCategoryOutlier = Math.abs(categoryZScore) > 2;
    }

    const isOutlier = isAmountOutlier || isCategoryOutlier;

    return {
      isOutlier,
      alerts: [
        ...(isAmountOutlier ? [{
          type: 'amount',
          message: `This expense ($${amount}) is ${zScore > 0 ? 'significantly higher' : 'significantly lower'} than your group's average ($${mean.toFixed(2)})`,
          severity: Math.abs(zScore) > 3 ? 'high' : 'medium'
        }] : []),
        ...(isCategoryOutlier ? [{
          type: 'category',
          message: `This ${category} expense ($${amount}) is unusual compared to typical ${category} expenses ($${categoryMean.toFixed(2)} average)`,
          severity: 'medium'
        }] : [])
      ],
      stats: {
        groupMean: mean.toFixed(2),
        groupStdDev: stdDev.toFixed(2),
        zScore: zScore.toFixed(2),
        categoryMean: categoryMean.toFixed(2)
      }
    };
  } catch (error) {
    console.error('Outlier detection error:', error);
    return { isOutlier: false, error: error.message };
  }
}

/**
 * Record expense history for audit trail
 */
export async function recordHistory(expenseId, action, changedBy, previousValues = null, newValues = null, note = null) {
  try {
    await ExpenseHistory.create({
      expenseId,
      action,
      changedBy,
      previousValues,
      newValues,
      note
    });
  } catch (error) {
    console.error('Failed to record expense history:', error);
    // Don't throw - history recording shouldn't block the main operation
  }
}

/**
 * Get expense history (audit trail)
 */
export async function getExpenseHistory(expenseId) {
  const history = await ExpenseHistory.findAll({
    where: { expenseId },
    include: [
      { model: User, as: 'changedByUser', attributes: ['id', 'name'] }
    ],
    order: [['created_at', 'DESC']]
  });

  return history.map(h => ({
    id: h.id,
    action: h.action,
    changedBy: h.changedByUser ? { id: h.changedByUser.id, name: h.changedByUser.name } : null,
    previousValues: h.previousValues,
    newValues: h.newValues,
    note: h.note,
    createdAt: h.created_at
  }));
}

/**
 * Soft delete an expense (can be restored)
 */
export async function softDeleteExpense(expenseId, userId) {
  const expense = await Expense.findByPk(expenseId);
  if (!expense) {
    throw new Error('Expense not found');
  }

  const previousValues = {
    status: expense.status,
    amount: expense.amount,
    description: expense.description
  };

  await expense.update({
    status: 'deleted',
    deletedAt: new Date(),
    deletedBy: userId
  });

  await recordHistory(expenseId, 'deleted', userId, previousValues, { status: 'deleted' });

  return expense;
}

/**
 * Restore a soft-deleted expense
 */
export async function restoreExpense(expenseId, userId) {
  const expense = await Expense.findByPk(expenseId);
  if (!expense) {
    throw new Error('Expense not found');
  }

  if (expense.status !== 'deleted') {
    throw new Error('Expense is not deleted');
  }

  const previousValues = {
    status: expense.status,
    deletedAt: expense.deletedAt,
    deletedBy: expense.deletedBy
  };

  await expense.update({
    status: 'active',
    deletedAt: null,
    deletedBy: null
  });

  await recordHistory(expenseId, 'restored', userId, previousValues, { status: 'active' });

  return expense;
}

/**
 * Update member role in a group
 */
export async function updateMemberRole(groupId, targetUserId, newRole, requesterId) {
  // Check requester permission
  const permission = await checkPermission(requesterId, groupId, 'admin');
  if (!permission.allowed) {
    throw new Error(permission.reason);
  }

  // Can't change owner's role unless you're the owner
  const targetMembership = await GroupMember.findOne({
    where: { groupId, userId: targetUserId }
  });

  if (!targetMembership) {
    throw new Error('Target user is not a member of this group');
  }

  if (targetMembership.role === 'owner' && permission.role !== 'owner') {
    throw new Error('Only the owner can change owner role');
  }

  // Can't promote to owner unless you're the owner
  if (newRole === 'owner' && permission.role !== 'owner') {
    throw new Error('Only the owner can transfer ownership');
  }

  await targetMembership.update({ role: newRole });

  return targetMembership;
}

export default {
  checkPermission,
  checkApprovalRequired,
  detectOutlier,
  recordHistory,
  getExpenseHistory,
  softDeleteExpense,
  restoreExpense,
  updateMemberRole
};


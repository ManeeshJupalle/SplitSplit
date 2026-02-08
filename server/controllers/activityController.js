import { Expense, ExpenseComment, Group, GroupMember, User, Settlement } from '../models/index.js';
import { Op } from 'sequelize';

// Get activity feed across all user's groups
export async function getActivityFeed(req, res) {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0 } = req.query;

    // Get all groups the user is a member of
    const memberships = await GroupMember.findAll({
      where: { userId },
      attributes: ['groupId']
    });

    const groupIds = memberships.map(m => m.groupId);

    if (groupIds.length === 0) {
      return res.json({ activities: [], hasMore: false });
    }

    // Get recent expenses
    const expenses = await Expense.findAll({
      where: { groupId: { [Op.in]: groupIds } },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] },
        { model: Group, as: 'group', attributes: ['id', 'name'] }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    // Get recent comments
    const comments = await ExpenseComment.findAll({
      include: [
        { model: User, as: 'author', attributes: ['id', 'name'] },
        {
          model: Expense,
          as: 'expense',
          where: { groupId: { [Op.in]: groupIds } },
          include: [{ model: Group, as: 'group', attributes: ['id', 'name'] }]
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    // Get recent settlements
    const settlements = await Settlement.findAll({
      where: { groupId: { [Op.in]: groupIds } },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] },
        { model: User, as: 'payee', attributes: ['id', 'name'] },
        { model: Group, as: 'group', attributes: ['id', 'name'] }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    // Combine and format activities
    const activities = [];

    expenses.forEach(e => {
      activities.push({
        id: `expense-${e.id}`,
        type: 'expense',
        timestamp: e.createdAt,
        group: { id: e.group?.id, name: e.group?.name },
        user: { id: e.payer?.id, name: e.payer?.name },
        data: {
          expenseId: e.id,
          description: e.description,
          amount: parseFloat(e.amount),
          category: e.category
        },
        message: `${e.payer?.name} added "${e.description}" ($${e.amount})`
      });
    });

    comments.forEach(c => {
      activities.push({
        id: `comment-${c.id}`,
        type: 'comment',
        timestamp: c.createdAt,
        group: { id: c.expense?.group?.id, name: c.expense?.group?.name },
        user: { id: c.author?.id, name: c.author?.name },
        data: {
          commentId: c.id,
          expenseId: c.expenseId,
          expenseDescription: c.expense?.description,
          content: c.content
        },
        message: `${c.author?.name} commented on "${c.expense?.description}"`
      });
    });

    settlements.forEach(s => {
      activities.push({
        id: `settlement-${s.id}`,
        type: 'settlement',
        timestamp: s.createdAt,
        group: { id: s.group?.id, name: s.group?.name },
        user: { id: s.payer?.id, name: s.payer?.name },
        data: {
          settlementId: s.id,
          payerId: s.payerId,
          payeeId: s.payeeId,
          payeeName: s.payee?.name,
          amount: parseFloat(s.amount)
        },
        message: `${s.payer?.name} paid ${s.payee?.name} $${s.amount}`
      });
    });

    // Sort by timestamp
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Limit results
    const limitedActivities = activities.slice(0, parseInt(limit));

    res.json({
      activities: limitedActivities,
      hasMore: activities.length > parseInt(limit)
    });
  } catch (error) {
    console.error('Get activity feed error:', error);
    res.status(500).json({ error: 'Failed to fetch activity feed' });
  }
}

// Get activity for a specific group
export async function getGroupActivity(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;
    const { limit = 20, offset = 0 } = req.query;

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get recent expenses for this group
    const expenses = await Expense.findAll({
      where: { groupId },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    const activities = expenses.map(e => ({
      id: `expense-${e.id}`,
      type: 'expense',
      timestamp: e.createdAt,
      user: { id: e.payer?.id, name: e.payer?.name },
      data: {
        expenseId: e.id,
        description: e.description,
        amount: parseFloat(e.amount),
        category: e.category
      },
      message: `${e.payer?.name} added "${e.description}" ($${e.amount})`
    }));

    res.json({
      activities,
      hasMore: expenses.length === parseInt(limit)
    });
  } catch (error) {
    console.error('Get group activity error:', error);
    res.status(500).json({ error: 'Failed to fetch group activity' });
  }
}

export default {
  getActivityFeed,
  getGroupActivity
};

import { Group, GroupMember, User, Expense, ExpenseSplit } from '../models/index.js';
import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';
import sequelize from '../config/database.js';

// Validation rules
export const createGroupValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Group name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Group name must be 2-100 characters')
];

export const addMemberValidation = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
];

// Create a new group
export async function createGroup(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description } = req.body;
    const userId = req.user.id;

    // Create group
    const group = await Group.create({
      name,
      description,
      createdBy: userId
    });

    // Add creator as first member
    await GroupMember.create({
      groupId: group.id,
      userId: userId
    });

    // Fetch group with creator info
    const groupWithCreator = await Group.findByPk(group.id, {
      include: [{
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'phoneNumber']
      }]
    });

    res.status(201).json({
      message: 'Group created successfully',
      group: groupWithCreator
    });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Failed to create group' });
  }
}

// Get all groups for current user
export async function getUserGroups(req, res) {
  try {
    const userId = req.user.id;

    // Get group IDs where user is a member (parameterized query to prevent SQL injection)
    const userMemberships = await GroupMember.findAll({
      where: { userId: parseInt(userId) },
      attributes: ['groupId']
    });
    const memberGroupIds = userMemberships.map(m => m.groupId);

    // If user is not a member of any groups, return empty array
    if (memberGroupIds.length === 0) {
      return res.json({ groups: [] });
    }

    const groups = await Group.findAll({
      include: [
        {
          model: User,
          as: 'members',
          attributes: ['id', 'name', 'phoneNumber'],
          through: { attributes: ['joinedAt'] }
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name']
        }
      ],
      where: {
        id: { [Op.in]: memberGroupIds }
      },
      order: [[sequelize.col('Group.created_at'), 'DESC']]
    });

    // Calculate balance for each group
    const groupsWithBalances = await Promise.all(groups.map(async (group) => {
      const balance = await calculateUserBalanceInGroup(userId, group.id);
      return {
        ...group.toJSON(),
        memberCount: group.members.length,
        yourBalance: balance
      };
    }));

    res.json({ groups: groupsWithBalances });
  } catch (error) {
    console.error('Get user groups error:', error);
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
}

// Get single group details
export async function getGroupDetails(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Check if user is member
    const isMember = await GroupMember.findOne({
      where: { groupId: id, userId: userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const group = await Group.findByPk(id, {
      include: [
        {
          model: User,
          as: 'members',
          attributes: ['id', 'name', 'phoneNumber', 'email'],
          through: { attributes: ['joinedAt'] }
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name']
        }
      ]
    });

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Calculate balances
    const balances = await calculateGroupBalances(id);

    res.json({
      group: {
        ...group.toJSON(),
        balances
      }
    });
  } catch (error) {
    console.error('Get group details error:', error);
    res.status(500).json({ error: 'Failed to fetch group details' });
  }
}

// Update group
export async function updateGroup(req, res) {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    const userId = req.user.id;

    const group = await Group.findByPk(id);

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Only creator can update
    if (group.createdBy !== userId) {
      return res.status(403).json({ error: 'Only group creator can update group details' });
    }

    await group.update({ name, description });

    res.json({
      message: 'Group updated successfully',
      group
    });
  } catch (error) {
    console.error('Update group error:', error);
    res.status(500).json({ error: 'Failed to update group' });
  }
}

// Delete group
export async function deleteGroup(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const group = await Group.findByPk(id);

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Only creator can delete
    if (group.createdBy !== userId) {
      return res.status(403).json({ error: 'Only group creator can delete group' });
    }

    await group.destroy();

    res.json({ message: 'Group deleted successfully' });
  } catch (error) {
    console.error('Delete group error:', error);
    res.status(500).json({ error: 'Failed to delete group' });
  }
}

// Add member to group by phone number
export async function addMember(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { phoneNumber } = req.body;
    const currentUserId = req.user.id;

    // Check if current user is member
    const isMember = await GroupMember.findOne({
      where: { groupId: id, userId: currentUserId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Find user by phone number (flexible matching)
    // First try exact match
    let userToAdd = await User.findOne({
      where: { phoneNumber },
      attributes: ['id', 'name', 'phoneNumber']
    });

    // If not found, try matching by digits only
    if (!userToAdd) {
      const digitsOnly = phoneNumber.replace(/\D/g, '');
      const allUsers = await User.findAll({
        attributes: ['id', 'name', 'phoneNumber']
      });
      userToAdd = allUsers.find(u => u.phoneNumber.replace(/\D/g, '') === digitsOnly);
    }

    if (!userToAdd) {
      return res.status(404).json({ error: 'User with this phone number not found. Make sure they have signed up first.' });
    }

    // Check if already member
    const existingMember = await GroupMember.findOne({
      where: { groupId: id, userId: userToAdd.id }
    });

    if (existingMember) {
      return res.status(400).json({ error: 'User is already a member of this group' });
    }

    // Add member
    await GroupMember.create({
      groupId: id,
      userId: userToAdd.id
    });

    res.status(201).json({
      message: 'Member added successfully',
      member: userToAdd
    });
  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({ error: 'Failed to add member' });
  }
}

// Remove member from group
export async function removeMember(req, res) {
  try {
    const { id, userId } = req.params;
    const currentUserId = req.user.id;

    const group = await Group.findByPk(id);

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Only creator can remove members (or user can remove themselves)
    if (group.createdBy !== currentUserId && parseInt(userId) !== currentUserId) {
      return res.status(403).json({ error: 'Not authorized to remove this member' });
    }

    // Can't remove group creator
    if (parseInt(userId) === group.createdBy) {
      return res.status(400).json({ error: 'Cannot remove group creator' });
    }

    const member = await GroupMember.findOne({
      where: { groupId: id, userId: userId }
    });

    if (!member) {
      return res.status(404).json({ error: 'Member not found in group' });
    }

    await member.destroy();

    res.json({ message: 'Member removed successfully' });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
}

// Helper function to calculate user's balance in a group
async function calculateUserBalanceInGroup(userId, groupId) {
  try {
    // Amount user owes (splits where user owes money)
    const owedResult = await ExpenseSplit.findAll({
      where: { userId, settled: false },
      include: [{
        model: Expense,
        as: 'expense',
        where: { groupId },
        required: true
      }],
      attributes: [[sequelize.fn('SUM', sequelize.col('amount_owed')), 'totalOwed']]
    });

    // Amount others owe user (expenses paid by user)
    const lentResult = await Expense.findAll({
      where: { groupId, paidBy: userId },
      include: [{
        model: ExpenseSplit,
        as: 'splits',
        where: {
          userId: { [Op.ne]: userId },
          settled: false
        },
        required: false
      }],
      attributes: [[sequelize.fn('SUM', sequelize.col('splits.amount_owed')), 'totalLent']]
    });

    const totalOwed = parseFloat(owedResult[0]?.dataValues?.totalOwed || 0);
    const totalLent = parseFloat(lentResult[0]?.dataValues?.totalLent || 0);

    return totalLent - totalOwed; // Positive = you are owed, Negative = you owe
  } catch (error) {
    console.error('Calculate balance error:', error);
    return 0;
  }
}

// Helper function to calculate all balances in a group
async function calculateGroupBalances(groupId) {
  try {
    // Get all members with their user info
    const members = await GroupMember.findAll({
      where: { groupId }
    });

    const balances = {};

    for (const member of members) {
      const userId = member.userId;
      const user = await User.findByPk(userId, { attributes: ['id', 'name'] });
      const balance = await calculateUserBalanceInGroup(userId, groupId);

      balances[userId] = {
        userId,
        name: user.name,
        balance
      };
    }

    return balances;
  } catch (error) {
    console.error('Calculate group balances error:', error);
    return {};
  }
}

export default {
  createGroup,
  getUserGroups,
  getGroupDetails,
  updateGroup,
  deleteGroup,
  addMember,
  removeMember
};

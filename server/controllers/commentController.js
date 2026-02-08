import { ExpenseComment, Expense, GroupMember, User } from '../models/index.js';
import { body, validationResult } from 'express-validator';

// Validation rules
export const createCommentValidation = [
  body('content')
    .trim()
    .notEmpty().withMessage('Comment content is required')
    .isLength({ max: 1000 }).withMessage('Comment must be less than 1000 characters')
];

// Add a comment to an expense
export async function addComment(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    const { expenseId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    // Get the expense and check group membership
    const expense = await Expense.findByPk(expenseId);
    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const isMember = await GroupMember.findOne({
      where: { groupId: expense.groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const comment = await ExpenseComment.create({
      expenseId,
      userId,
      content
    });

    // Fetch with author info
    const commentWithAuthor = await ExpenseComment.findByPk(comment.id, {
      include: [{
        model: User,
        as: 'author',
        attributes: ['id', 'name']
      }]
    });

    // Serialize to camelCase for frontend
    const serializedComment = {
      id: commentWithAuthor.id,
      expenseId: commentWithAuthor.expenseId,
      userId: commentWithAuthor.userId,
      content: commentWithAuthor.content,
      createdAt: commentWithAuthor.createdAt || commentWithAuthor.created_at || commentWithAuthor.dataValues.created_at,
      author: commentWithAuthor.author
    };

    res.status(201).json({
      message: 'Comment added successfully',
      comment: serializedComment
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
}

// Get comments for an expense
export async function getComments(req, res) {
  try {
    const { expenseId } = req.params;
    const userId = req.user.id;

    // Get the expense and check group membership
    const expense = await Expense.findByPk(expenseId);
    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const isMember = await GroupMember.findOne({
      where: { groupId: expense.groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const comments = await ExpenseComment.findAll({
      where: { expenseId },
      include: [{
        model: User,
        as: 'author',
        attributes: ['id', 'name']
      }],
      order: [['created_at', 'ASC']]
    });

    // Serialize to camelCase for frontend
    const serializedComments = comments.map(comment => ({
      id: comment.id,
      expenseId: comment.expenseId,
      userId: comment.userId,
      content: comment.content,
      createdAt: comment.createdAt || comment.created_at || comment.dataValues.created_at,
      author: comment.author
    }));

    res.json({ comments: serializedComments });
  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
}

// Update a comment
export async function updateComment(req, res) {
  try {
    const { commentId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    const comment = await ExpenseComment.findByPk(commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Only the author can update
    if (comment.userId !== userId) {
      return res.status(403).json({ error: 'You can only edit your own comments' });
    }

    await comment.update({ content });

    res.json({
      message: 'Comment updated successfully',
      comment
    });
  } catch (error) {
    console.error('Update comment error:', error);
    res.status(500).json({ error: 'Failed to update comment' });
  }
}

// Delete a comment
export async function deleteComment(req, res) {
  try {
    const { commentId } = req.params;
    const userId = req.user.id;

    const comment = await ExpenseComment.findByPk(commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Only the author can delete
    if (comment.userId !== userId) {
      return res.status(403).json({ error: 'You can only delete your own comments' });
    }

    await comment.destroy();

    res.json({ message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({ error: 'Failed to delete comment' });
  }
}

export default {
  createCommentValidation,
  addComment,
  getComments,
  updateComment,
  deleteComment
};

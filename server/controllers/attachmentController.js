import { ExpenseAttachment, Expense, GroupMember, User } from '../models/index.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.join(__dirname, '../uploads');

// Ensure uploads dir exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Upload attachment to an expense
export async function uploadAttachment(req, res) {
  try {
    const { expenseId } = req.params;
    const userId = req.user.id;

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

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

    // Check file limit (max 5 attachments per expense)
    const existingCount = await ExpenseAttachment.count({ where: { expenseId } });
    if (existingCount >= 5) {
      return res.status(400).json({ error: 'Maximum 5 attachments allowed per expense' });
    }

    // Save file to disk
    const filename = `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const filePath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, req.file.buffer);

    const attachment = await ExpenseAttachment.create({
      expenseId,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size,
      filePath: filename,
      fileData: null, // Don't store in DB
      uploadedBy: userId
    });

    res.status(201).json({
      message: 'Attachment uploaded successfully',
      attachment: {
        id: attachment.id,
        fileName: attachment.fileName,
        fileType: attachment.fileType,
        fileSize: attachment.fileSize,
        uploadedBy: attachment.uploadedBy,
        createdAt: attachment.createdAt
      }
    });
  } catch (error) {
    console.error('Upload attachment error:', error);
    res.status(500).json({ error: 'Failed to upload attachment' });
  }
}

// Get attachments for an expense
export async function getAttachments(req, res) {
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

    const attachments = await ExpenseAttachment.findAll({
      where: { expenseId },
      attributes: ['id', 'fileName', 'fileType', 'fileSize', 'uploadedBy', 'created_at'],
      include: [{
        model: User,
        as: 'uploader',
        attributes: ['id', 'name']
      }],
      order: [['created_at', 'ASC']]
    });

    res.json({ attachments });
  } catch (error) {
    console.error('Get attachments error:', error);
    res.status(500).json({ error: 'Failed to fetch attachments' });
  }
}

// Download/view a specific attachment
export async function getAttachment(req, res) {
  try {
    const { attachmentId } = req.params;
    const userId = req.user.id;

    const attachment = await ExpenseAttachment.findByPk(attachmentId, {
      include: [{
        model: Expense,
        as: 'expense',
        attributes: ['groupId']
      }]
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const isMember = await GroupMember.findOne({
      where: { groupId: attachment.expense.groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Set headers for file download
    res.setHeader('Content-Type', attachment.fileType);
    res.setHeader('Content-Disposition', `inline; filename="${attachment.fileName}"`);
    res.setHeader('Content-Length', attachment.fileSize);

    // Check for file on disk
    if (attachment.filePath) {
      const absolutePath = path.join(UPLOADS_DIR, attachment.filePath);
      if (fs.existsSync(absolutePath)) {
        const stream = fs.createReadStream(absolutePath);
        stream.pipe(res);
        return;
      }
    }

    // Fallback to DB BLOB if exists
    if (attachment.fileData) {
      res.send(attachment.fileData);
    } else {
      res.status(404).json({ error: 'Attachment file content not found' });
    }
  } catch (error) {
    console.error('Get attachment error:', error);
    res.status(500).json({ error: 'Failed to fetch attachment' });
  }
}

// Get all attachments for a group (gallery view)
export async function getGroupAttachments(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // Check group membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get all expenses for this group
    const expenses = await Expense.findAll({
      where: { groupId },
      attributes: ['id', 'description', 'expenseDate']
    });

    const expenseIds = expenses.map(e => e.id);

    // Get all attachments for these expenses
    const attachments = await ExpenseAttachment.findAll({
      where: { expenseId: expenseIds },
      attributes: ['id', 'expenseId', 'fileName', 'fileType', 'fileSize', 'uploadedBy', 'created_at'],
      include: [{
        model: User,
        as: 'uploader',
        attributes: ['id', 'name']
      }, {
        model: Expense,
        as: 'expense',
        attributes: ['id', 'description', 'expenseDate', 'amount']
      }],
      order: [['created_at', 'DESC']]
    });

    res.json({ attachments });
  } catch (error) {
    console.error('Get group attachments error:', error);
    res.status(500).json({ error: 'Failed to fetch group attachments' });
  }
}

// Delete an attachment
export async function deleteAttachment(req, res) {
  try {
    const { attachmentId } = req.params;
    const userId = req.user.id;

    const attachment = await ExpenseAttachment.findByPk(attachmentId, {
      include: [{
        model: Expense,
        as: 'expense',
        attributes: ['groupId', 'paidBy']
      }]
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    // Only uploader or expense payer can delete
    if (attachment.uploadedBy !== userId && attachment.expense.paidBy !== userId) {
      return res.status(403).json({ error: 'Not authorized to delete this attachment' });
    }

    // Delete file from disk if exists
    if (attachment.filePath) {
      const absolutePath = path.join(UPLOADS_DIR, attachment.filePath);
      if (fs.existsSync(absolutePath)) {
        try {
          fs.unlinkSync(absolutePath);
        } catch (err) {
          console.error('Failed to delete file from disk:', err);
        }
      }
    }

    await attachment.destroy();

    res.json({ message: 'Attachment deleted successfully' });
  } catch (error) {
    console.error('Delete attachment error:', error);
    res.status(500).json({ error: 'Failed to delete attachment' });
  }
}

export default {
  uploadAttachment,
  getAttachments,
  getAttachment,
  getGroupAttachments,
  deleteAttachment
};

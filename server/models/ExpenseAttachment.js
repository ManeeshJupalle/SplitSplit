import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const ExpenseAttachment = sequelize.define('ExpenseAttachment', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  expenseId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'expense_id',
    references: {
      model: 'expenses',
      key: 'id'
    }
  },
  fileName: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'file_name'
  },
  fileType: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'file_type'
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'file_size'
  },
  filePath: {
    type: DataTypes.STRING(1024),
    allowNull: true, // Nullable for backward compatibility or S3 URLs
    field: 'file_path'
  },
  // Legacy field, kept for compatibility but should be deprecated
  fileData: {
    type: DataTypes.BLOB('long'),
    allowNull: true,
    field: 'file_data'
  },
  uploadedBy: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'uploaded_by',
    references: {
      model: 'users',
      key: 'id'
    }
  }
}, {
  tableName: 'expense_attachments',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

export default ExpenseAttachment;

import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Expense = sequelize.define('Expense', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  groupId: {
    type: DataTypes.INTEGER,
    allowNull: true, // Allow null for friend-to-friend expenses
    field: 'group_id',
    references: {
      model: 'groups',
      key: 'id'
    }
  },
  description: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0.01
    }
  },
  category: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: 'Other'
  },
  paidBy: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'paid_by',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  receiptImageUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'receipt_image_url'
  },
  expenseDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'expense_date',
    defaultValue: DataTypes.NOW
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'USD'
  },
  // Trust & Safety fields
  status: {
    type: DataTypes.ENUM('active', 'pending_approval', 'deleted'),
    defaultValue: 'active',
    allowNull: false
  },
  deletedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'deleted_at'
  },
  deletedBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'deleted_by',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  approvalRequired: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    field: 'approval_required'
  },
  approvedBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'approved_by',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'approved_at'
  }
}, {
  tableName: 'expenses',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  paranoid: false // We handle soft delete manually
});

export default Expense;

import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const ExpenseHistory = sequelize.define('ExpenseHistory', {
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
  action: {
    type: DataTypes.ENUM('created', 'updated', 'deleted', 'restored', 'approved', 'rejected'),
    allowNull: false
  },
  changedBy: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'changed_by',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  previousValues: {
    type: DataTypes.JSON,
    allowNull: true,
    field: 'previous_values'
  },
  newValues: {
    type: DataTypes.JSON,
    allowNull: true,
    field: 'new_values'
  },
  note: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  tableName: 'expense_history',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: false
});

export default ExpenseHistory;


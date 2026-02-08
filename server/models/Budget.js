import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Budget = sequelize.define('Budget', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  groupId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'group_id'
  },
  category: {
    type: DataTypes.STRING(50),
    allowNull: true // null means overall group budget
  },
  budgetAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    field: 'budget_amount'
  },
  period: {
    type: DataTypes.ENUM('weekly', 'monthly', 'yearly'),
    defaultValue: 'monthly'
  },
  startDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'start_date'
  },
  endDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'end_date'
  },
  alertThreshold: {
    type: DataTypes.INTEGER,
    defaultValue: 80, // Alert when 80% of budget is used
    field: 'alert_threshold'
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    field: 'is_active'
  },
  createdBy: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'created_by'
  }
}, {
  tableName: 'budgets',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

export default Budget;

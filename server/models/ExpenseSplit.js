import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const ExpenseSplit = sequelize.define('ExpenseSplit', {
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
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'user_id',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  amountOwed: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    field: 'amount_owed',
    validate: {
      min: 0
    }
  },
  settled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  settledAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'settled_at'
  },
  shares: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
    validate: {
      min: 1
    },
    comment: 'Number of shares for share-based splitting'
  }
}, {
  tableName: 'expense_splits',
  timestamps: false,
  indexes: [
    {
      unique: true,
      fields: ['expense_id', 'user_id']
    }
  ]
});

export default ExpenseSplit;

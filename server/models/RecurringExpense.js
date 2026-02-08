import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const RecurringExpense = sequelize.define('RecurringExpense', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  groupId: {
    type: DataTypes.INTEGER,
    allowNull: false,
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
  frequency: {
    type: DataTypes.ENUM('daily', 'weekly', 'biweekly', 'monthly', 'yearly'),
    allowNull: false,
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
  nextDueDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'next_due_date'
  },
  splitType: {
    type: DataTypes.ENUM('equal', 'custom', 'percentage'),
    allowNull: false,
    defaultValue: 'equal',
    field: 'split_type'
  },
  splitData: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'split_data',
    get() {
      const rawValue = this.getDataValue('splitData');
      return rawValue ? JSON.parse(rawValue) : null;
    },
    set(value) {
      this.setDataValue('splitData', value ? JSON.stringify(value) : null);
    }
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'is_active'
  },
  createdBy: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'created_by',
    references: {
      model: 'users',
      key: 'id'
    }
  }
}, {
  tableName: 'recurring_expenses',
  timestamps: true
});

export default RecurringExpense;

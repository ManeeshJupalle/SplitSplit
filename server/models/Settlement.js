import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Settlement = sequelize.define('Settlement', {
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
  payerId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'payer_id',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  payeeId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'payee_id',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0.01
    }
  },
  settlementDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'settlement_date',
    defaultValue: DataTypes.NOW
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'settlements',
  timestamps: true,
  updatedAt: false
});

export default Settlement;

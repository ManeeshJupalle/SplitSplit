import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const UserCategory = sequelize.define('UserCategory', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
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
  name: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  icon: {
    type: DataTypes.STRING(10),
    defaultValue: '📁'
  },
  color: {
    type: DataTypes.STRING(7),
    defaultValue: '#6c757d'
  }
}, {
  tableName: 'user_categories',
  indexes: [
    {
      unique: true,
      fields: ['user_id', 'name']
    }
  ]
});

export default UserCategory;

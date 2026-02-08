import { Sequelize } from 'sequelize';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Determine which database to use based on environment
const useSupabase = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

let sequelize;

if (useSupabase) {
  // Supabase PostgreSQL configuration
  const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

  sequelize = new Sequelize(connectionString, {
    dialect: 'postgres',
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false // For Supabase connection
      }
    },
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    define: {
      timestamps: true,
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    },
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  });

  console.log('📡 Using Supabase PostgreSQL database');
} else {
  // SQLite local database (fallback for development)
  const dbPath = path.join(__dirname, '..', 'database.sqlite');

  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: dbPath,
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    define: {
      timestamps: true,
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    }
  });

  console.log('💾 Using local SQLite database');
}

// Test connection
export async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('✓ Database connection established successfully');
    return true;
  } catch (error) {
    console.error('✗ Unable to connect to database:', error);
    return false;
  }
}

// Sync database (create tables)
export async function syncDatabase(options = {}) {
  try {
    await sequelize.sync(options);
    console.log('✓ Database synchronized');
    return true;
  } catch (error) {
    console.error('✗ Database sync failed:', error);
    return false;
  }
}

// Get current database type
export function getDatabaseType() {
  return useSupabase ? 'postgresql' : 'sqlite';
}

export default sequelize;

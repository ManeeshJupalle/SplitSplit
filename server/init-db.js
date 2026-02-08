import 'dotenv/config';
import sequelize, { syncDatabase } from './config/database.js';
import './models/index.js'; // Load all models and associations

async function initDatabase() {
  console.log('Starting database initialization...\n');

  try {
    await sequelize.authenticate();
    console.log('✓ Database connection established\n');

    // Sync database
    // WARNING: { force: true } will drop all tables and recreate them
    // Only use in development!
    const isDevelopment = process.env.NODE_ENV !== 'production';

    if (isDevelopment) {
      console.log('⚠️  Running in DEVELOPMENT mode - will drop and recreate tables');
      await syncDatabase({ force: true });
    } else {
      console.log('Running in PRODUCTION mode - will only create missing tables');
      await syncDatabase({ alter: true });
    }

    console.log('✓ Database tables created successfully\n');

    // Print created tables
    const tables = await sequelize.getQueryInterface().showAllTables();
    console.log('Created tables:');
    tables.forEach(table => console.log(`  - ${table}`));

    console.log('\n✅ Database initialization complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  }
}

initDatabase();

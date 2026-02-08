# SplitSplit Database Schema

## Overview
Full-featured expense splitting app with authentication, groups, expenses, and statistics.

## Database Choice
Using **SQLite** with **Sequelize ORM** for simplicity and portability.

## Schema Design

### 1. Users Table
```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone_number VARCHAR(20) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2. Groups Table
```sql
CREATE TABLE groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);
```

### 3. Group Members Table (Many-to-Many)
```sql
CREATE TABLE group_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(group_id, user_id)
);
```

### 4. Expenses Table
```sql
CREATE TABLE expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  category VARCHAR(50), -- e.g., 'groceries', 'electricity', 'rent'
  paid_by INTEGER NOT NULL, -- user_id who paid
  receipt_image_url TEXT, -- optional receipt image
  expense_date DATE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
  FOREIGN KEY (paid_by) REFERENCES users(id)
);
```

### 5. Expense Splits Table (Who owes what)
```sql
CREATE TABLE expense_splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  amount_owed DECIMAL(10, 2) NOT NULL, -- what this user owes
  settled BOOLEAN DEFAULT FALSE,
  settled_at DATETIME,
  FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE(expense_id, user_id)
);
```

### 6. Settlements Table (Payment history)
```sql
CREATE TABLE settlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  payer_id INTEGER NOT NULL, -- who paid
  payee_id INTEGER NOT NULL, -- who received
  amount DECIMAL(10, 2) NOT NULL,
  settlement_date DATE NOT NULL,
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
  FOREIGN KEY (payer_id) REFERENCES users(id),
  FOREIGN KEY (payee_id) REFERENCES users(id)
);
```

## Relationships

```
Users (1) ─── (M) GroupMembers ─── (M) Groups
Users (1) ─── (M) Expenses (paid_by)
Expenses (1) ─── (M) ExpenseSplits ─── (M) Users
Groups (1) ─── (M) Expenses
Groups (1) ─── (M) Settlements
Users (1) ─── (M) Settlements (as payer)
Users (1) ─── (M) Settlements (as payee)
```

## Key Features Supported

1. **Authentication**: Phone number + password
2. **Groups**: Multiple groups per user
3. **Expenses**: Track who paid, amount, category, date
4. **Splits**: Flexible splitting (equal, unequal, custom amounts)
5. **History**: Unlimited historical data with dates
6. **Balances**: Calculate who owes whom
7. **Statistics**: Category-wise spending, monthly/yearly views
8. **Settlements**: Track when debts are paid

## API Endpoints to Implement

### Auth
- POST /api/auth/signup - Register new user
- POST /api/auth/login - Login with phone + password
- GET /api/auth/me - Get current user info

### Groups
- POST /api/groups - Create new group
- GET /api/groups - List user's groups
- GET /api/groups/:id - Get group details
- PUT /api/groups/:id - Update group
- DELETE /api/groups/:id - Delete group
- POST /api/groups/:id/members - Add member by phone
- DELETE /api/groups/:id/members/:userId - Remove member

### Expenses
- POST /api/groups/:groupId/expenses - Create expense
- GET /api/groups/:groupId/expenses - List expenses (paginated)
- GET /api/expenses/:id - Get expense details
- PUT /api/expenses/:id - Update expense
- DELETE /api/expenses/:id - Delete expense
- GET /api/groups/:groupId/balances - Get who owes whom

### User-specific
- GET /api/groups/:groupId/users/:userId/expenses - Get user's expenses in group
- GET /api/groups/:groupId/statistics - Get spending statistics

### Settlements
- POST /api/groups/:groupId/settlements - Record payment
- GET /api/groups/:groupId/settlements - List settlements

## Categories
Pre-defined categories for statistics:
- Groceries
- Electricity
- Gas/Utilities
- Rent
- Internet/Mobile
- Entertainment
- Food & Dining
- Transportation
- Shopping
- Healthcare
- Other

## Next Steps
1. Install Sequelize and SQLite
2. Create models
3. Implement authentication middleware
4. Build API endpoints
5. Update frontend for new features

# SplitSplit - Splitwise-like Features Implementation Plan

## What's Been Completed ✅

1. **Database Schema Design** - Complete schema for users, groups, expenses, splits, settlements
2. **Dependencies Installed** - Sequelize, SQLite, bcrypt, jsonwebtoken
3. **Database Configuration** - SQLite setup with Sequelize ORM
4. **Data Models Created**:
   - User (with password hashing)
   - Group
   - GroupMember
   - Expense
   - ExpenseSplit
   - Settlement
5. **Model Associations** - All relationships defined

## What Needs to Be Implemented

### Backend (Server)

#### Phase 1: Authentication (2-3 hours)
- [ ] JWT middleware for protected routes
- [ ] Auth controller:
  - POST /api/auth/signup - Register with phone + password + name
  - POST /api/auth/login - Login returns JWT token
  - GET /api/auth/me - Get current user
- [ ] Password validation rules
- [ ] Phone number validation

#### Phase 2: Group Management (3-4 hours)
- [ ] Group controller:
  - POST /api/groups - Create group
  - GET /api/groups - List user's groups with member count
  - GET /api/groups/:id - Get group details + members + balances
  - PUT /api/groups/:id - Update group name/description
  - DELETE /api/groups/:id - Delete group (if creator)
  - POST /api/groups/:id/members - Add member by phone number
  - DELETE /api/groups/:id/members/:userId - Remove member
- [ ] Authorization (only members can view, only creator can delete)

#### Phase 3: Expense Management (4-5 hours)
- [ ] Expense controller:
  - POST /api/groups/:groupId/expenses - Create expense with splits
  - GET /api/groups/:groupId/expenses - List expenses (paginated, sorted by date)
  - GET /api/expenses/:id - Get expense details with splits
  - PUT /api/expenses/:id - Update expense
  - DELETE /api/expenses/:id - Delete expense (if creator)
- [ ] Split calculation logic (equal split, custom amounts)
- [ ] Balance calculation (who owes whom)

#### Phase 4: Statistics & Analytics (2-3 hours)
- [ ] Statistics controller:
  - GET /api/groups/:groupId/statistics - Category breakdown
  - Query params: period (month/year/all-time), startDate, endDate
- [ ] Calculate spending by category
- [ ] Monthly/yearly aggregations

#### Phase 5: Settlement & Payments (2 hours)
- [ ] Settlement controller:
  - POST /api/groups/:groupId/settlements - Record payment
  - GET /api/groups/:groupId/settlements - List payments
- [ ] Update expense_splits.settled when payment made

#### Phase 6: User-Specific Views (2 hours)
- [ ] GET /api/groups/:groupId/users/:userId/expenses - User's expenses in group
- [ ] GET /api/users/:userId/balances - Overall balances across all groups

### Frontend (Client)

#### Phase 1: Authentication UI (3-4 hours)
- [ ] Login page (phone number + password)
- [ ] Signup page (phone + password + name)
- [ ] Store JWT token in localStorage
- [ ] Axios interceptor for auth headers
- [ ] Protected routes (redirect to login if not authenticated)
- [ ] Logout functionality

#### Phase 2: Groups List & Navigation (3-4 hours)
- [ ] Groups list page (like Splitwise home)
  - Show all groups
  - Show total balance per group (you owe / you are owed)
  - Create new group button
- [ ] Group creation modal/page
- [ ] Group detail page
  - Timeline view of expenses
  - Member list
  - Add member functionality (by phone number)
  - Statistics button
  - Settle up button

#### Phase 3: Expense Timeline View (4-5 hours)
- [ ] Timeline component (like screenshot):
  - Group expenses by month/year
  - Show date, description, category icon
  - Show who paid and amounts
  - Color coding (you borrowed/you lent/not involved)
  - Infinite scroll or pagination
- [ ] Expense detail modal:
  - Full breakdown
  - Who paid
  - Who owes what
  - Edit/Delete buttons (if authorized)

#### Phase 4: Add/Edit Expense (4-5 hours)
- [ ] Add expense modal/page:
  - Description input
  - Amount input
  - Category dropdown
  - Date picker
  - Who paid selector
  - Split method (equal/custom/percentage)
  - Member selection for split
  - Receipt upload (optional)
- [ ] Edit expense (same form, pre-filled)
- [ ] Calculate splits automatically

#### Phase 5: Per-Person View (2-3 hours)
- [ ] When click on a person in group:
  - Show all expenses involving that person
  - Show balance with that person
  - Settle up button for that person
- [ ] Settlement modal:
  - Enter amount paid
  - Date
  - Note (optional)

#### Phase 6: Statistics Dashboard (3-4 hours)
- [ ] Statistics page/modal for group:
  - Pie chart for category breakdown
  - Bar chart for monthly spending
  - Filter: This Month / Last Month / This Year / All Time
  - Total spent
  - Spending by category table
- [ ] Use Chart.js or Recharts for visualizations

#### Phase 7: Responsive & Polish (2-3 hours)
- [ ] Mobile-optimized views
- [ ] Loading states
- [ ] Error handling
- [ ] Empty states (no groups, no expenses)
- [ ] Confirmation dialogs (delete expense, remove member)

## Total Estimated Time
- **Backend**: ~15-20 hours
- **Frontend**: ~20-25 hours
- **Total**: ~35-45 hours

## Suggested Implementation Order

### Week 1: Core Backend + Basic Auth UI
1. Authentication (backend + frontend)
2. Groups (backend + frontend list)
3. Database initialization

### Week 2: Expenses & Timeline
4. Expense management (backend)
5. Timeline view (frontend)
6. Add/edit expense (frontend)

### Week 3: Features & Polish
7. Statistics (backend + frontend)
8. Per-person view
9. Settlements
10. Responsive design & polish

## Database Initialization Script Needed

Create `server/init-db.js`:
```javascript
import sequelize, { syncDatabase } from './config/database.js';
import './models/index.js'; // Load all models and associations

async function initDatabase() {
  try {
    await sequelize.authenticate();
    console.log('✓ Database connected');

    // Drop and recreate tables (use { force: true } only in development!)
    await syncDatabase({ force: process.env.NODE_ENV !== 'production' });
    console.log('✓ Database tables created');

    process.exit(0);
  } catch (error) {
    console.error('Database initialization failed:', error);
    process.exit(1);
  }
}

initDatabase();
```

Run with: `node server/init-db.js`

## Next Immediate Steps

1. Review this plan and confirm scope
2. Create database initialization script
3. Start with Phase 1: Authentication (backend + frontend)
4. Test each phase before moving to next

## Questions to Clarify

1. Do you want to implement all features or start with MVP?
2. Should we add receipt image upload? (requires file storage setup)
3. Do you need push notifications/email notifications?
4. Should settlements automatically mark splits as settled?
5. Do you want to keep the existing receipt scanning feature integrated?

Let me know which phases you want me to implement first!

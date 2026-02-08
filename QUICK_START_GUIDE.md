# SplitSplit - Quick Start Guide

## ✅ What's Been Completed

### Backend Infrastructure
1. ✅ Database schema designed and created (6 tables)
2. ✅ SQLite database initialized
3. ✅ Sequelize models with associations
4. ✅ Authentication system (JWT-based)
5. ✅ Auth endpoints (signup, login, /me)
6. ✅ Receipt parsing with category detection
7. ✅ Command processing (chat assistant)

### Files Created
- `server/config/database.js` - Database configuration
- `server/models/` - User, Group, Expense, etc.
- `server/middleware/auth.js` - JWT authentication
- `server/controllers/authController.js` - Auth logic
- `server/init-db.js` - Database initialization
- `server/server-new.js` - New integrated server

## 🚀 How to Test What's Working Now

### 1. Start the New Server

```bash
# Stop old server (Ctrl+C)
cd server
node server-new.js
```

You should see:
```
✓ Database connection established successfully
✓ Server running on http://localhost:3001
```

### 2. Test Authentication

**Signup (Create Account):**
```bash
curl -X POST http://localhost:3001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+1234567890",
    "password": "password123",
    "name": "John Doe"
  }'
```

Response:
```json
{
  "message": "User created successfully",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "phoneNumber": "+1234567890",
    "name": "John Doe"
  }
}
```

**Login:**
```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+1234567890",
    "password": "password123"
  }'
```

**Get Current User (with token):**
```bash
curl http://localhost:3001/api/auth/me \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

### 3. Test Receipt Scanning (Still Works!)

Upload a receipt image - it now also detects category and suggests description.

##  What You Need To Implement Next

I've created the foundation. Here's what remains and estimated time:

### Phase 1: Groups API (4-6 hours) - PRIORITY
Create `server/controllers/groupController.js` with:
- POST /api/groups - Create group
- GET /api/groups - List user's groups
- POST /api/groups/:id/members - Add member by phone
- GET /api/groups/:id - Get group details

### Phase 2: Expenses API (5-7 hours) - PRIORITY
Create `server/controllers/expenseController.js` with:
- POST /api/groups/:groupId/expenses - Create expense from receipt
- GET /api/groups/:groupId/expenses - List timeline
- GET /api/groups/:groupId/balances - Who owes whom

### Phase 3: Frontend Auth (3-4 hours)
- Login/Signup pages
- JWT storage in localStorage
- Protected routes
- Axios interceptor for auth headers

### Phase 4: Frontend Groups UI (6-8 hours)
- Groups list page
- Create group modal
- Group detail with timeline
- Add member dialog

### Phase 5: Expense Integration (4-5 hours)
- "Save as Expense" button after receipt scan
- Connect receipt data to expense creation
- Show in timeline

### Phase 6: Statistics (3-4 hours)
- Category breakdown
- Monthly/yearly filters
- Charts

## 📦 Current Project Structure

```
SplitSplit/
├── server/
│   ├── config/
│   │   └── database.js ✅
│   ├── models/
│   │   ├── User.js ✅
│   │   ├── Group.js ✅
│   │   ├── Expense.js ✅
│   │   ├── ExpenseSplit.js ✅
│   │   ├── Settlement.js ✅
│   │   ├── GroupMember.js ✅
│   │   └── index.js ✅
│   ├── middleware/
│   │   └── auth.js ✅
│   ├── controllers/
│   │   ├── authController.js ✅
│   │   ├── groupController.js ⏳ TODO
│   │   ├── expenseController.js ⏳ TODO
│   │   └── statisticsController.js ⏳ TODO
│   ├── server-new.js ✅
│   ├── init-db.js ✅
│   ├── database.sqlite ✅
│   └── .env ✅
├── client/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Login.tsx ⏳ TODO
│   │   │   ├── Signup.tsx ⏳ TODO
│   │   │   ├── Groups.tsx ⏳ TODO
│   │   │   └── GroupDetail.tsx ⏳ TODO
│   │   ├── components/ (existing)
│   │   └── utils/
│   │       └── api.ts ⏳ TODO (axios with auth)
└── docs/
    ├── DATABASE_SCHEMA.md ✅
    ├── IMPLEMENTATION_PLAN.md ✅
    └── QUICK_START_GUIDE.md ✅ (this file)
```

## 🎯 Recommended Next Steps

### Option 1: I Continue Building (Recommended)
Let me implement the remaining controllers and frontend pages in phases. This will take multiple sessions but I'll deliver working features incrementally.

**Timeline:**
- Session 1 (now): Groups API + basic frontend
- Session 2: Expenses API + timeline view
- Session 3: Statistics + polish

### Option 2: You Build From Here
I've created all the infrastructure. You can:
1. Copy controller patterns from `authController.js`
2. Follow the `IMPLEMENTATION_PLAN.md`
3. Use the database models I created
4. Ask me questions as you build

### Option 3: Hybrid
I build the complex parts (expense calculations, balances, statistics), you build the UI pages following my examples.

## 🔧 Development Workflow

1. **Make changes to server code**
2. **Restart server**: `node server-new.js`
3. **Test with curl or Postman**
4. **Once backend works, build frontend**
5. **Test end-to-end**

## 📝 Notes

- Database file: `server/database.sqlite` (auto-created)
- JWT tokens expire in 30 days
- All passwords are bcrypt hashed
- Phone numbers are unique (can't register twice)
- Receipt scanning still works exactly as before
- Chat assistant still works exactly as before

## ❓ Common Issues

**Database locked error:**
- Stop all server instances
- Delete `database.sqlite`
- Run `node init-db.js` again

**JWT errors:**
- Check JWT_SECRET in `.env`
- Token might be expired (30 days)

**Can't login:**
- Make sure you signed up first
- Check phone number format matches exactly

## 🎉 What's Working Right Now

✅ User signup/login
✅ JWT authentication
✅ Receipt scanning (with category detection!)
✅ Chat assistant
✅ Database persistence
✅ Password hashing
✅ All models and relationships

## Would You Like Me To Continue?

Reply with:
- **"Continue with groups"** - I'll implement group management next
- **"Show me example"** - I'll create one complete feature end-to-end as a template
- **"I'll take it from here"** - I'll provide additional guidance docs

Let me know how you'd like to proceed!

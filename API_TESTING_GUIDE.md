# API Testing Guide

## Starting the New Server

```bash
# Stop old server (Ctrl+C if running)
cd server
npm run dev
```

You should see all the endpoints listed!

## Testing with curl

### 1. Signup

```bash
curl -X POST http://localhost:3001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+1234567890",
    "password": "password123",
    "name": "John Doe"
  }'
```

**Save the token from response!**

### 2. Login

```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+1234567890",
    "password": "password123"
  }'
```

### 3. Create Group

```bash
curl -X POST http://localhost:3001/api/groups \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{
    "name": "Roommates",
    "description": "Apartment expenses"
  }'
```

**Save the group ID!**

### 4. Add Member to Group

First, create another user, then:

```bash
curl -X POST http://localhost:3001/api/groups/1/members \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{
    "phoneNumber": "+0987654321"
  }'
```

### 5. Create Expense

```bash
curl -X POST http://localhost:3001/api/groups/1/expenses \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{
    "description": "Groceries from Costco",
    "amount": 150.50,
    "category": "Groceries",
    "paidBy": 1,
    "splits": [
      {"userId": 1, "amount": 75.25},
      {"userId": 2, "amount": 75.25}
    ],
    "expenseDate": "2025-01-20"
  }'
```

### 6. Get Group Timeline

```bash
curl http://localhost:3001/api/groups/1/expenses \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

### 7. Get Balances

```bash
curl http://localhost:3001/api/groups/1/balances \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

## Complete Test Flow

```bash
# 1. Create first user
curl -X POST http://localhost:3001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"+1111111111","password":"pass123","name":"Alice"}'

# 2. Create second user
curl -X POST http://localhost:3001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"+2222222222","password":"pass123","name":"Bob"}'

# 3. Login as Alice (save token)
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"+1111111111","password":"pass123"}' \
  | grep -o '"token":"[^"]*' | cut -d'"' -f4)

# 4. Create group
curl -X POST http://localhost:3001/api/groups \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"Test Group"}'

# 5. Add Bob to group
curl -X POST http://localhost:3001/api/groups/1/members \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"phoneNumber":"+2222222222"}'

# 6. Create expense
curl -X POST http://localhost:3001/api/groups/1/expenses \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "description":"Dinner",
    "amount":60,
    "category":"Food & Dining",
    "splits":[{"userId":1,"amount":30},{"userId":2,"amount":30}]
  }'

# 7. Check balances
curl http://localhost:3001/api/groups/1/balances \
  -H "Authorization: Bearer $TOKEN"
```

## Frontend is Next!

Backend is complete and working. Now we build the UI!

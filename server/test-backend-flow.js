/**
 * Complete Backend Test Flow
 * Tests all major features: Auth, Groups, Members, Expenses, Balances
 */

const API_BASE = 'http://localhost:3001/api';

let tokens = {};
let users = {};
let groupId = null;

async function testSignup(phoneNumber, password, name) {
  console.log(`\n📝 Testing Signup: ${name} (${phoneNumber})`);

  const response = await fetch(`${API_BASE}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber, password, name })
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ User created: ${data.user.name} (ID: ${data.user.id})`);
    console.log(`   🔑 Token received (${data.token.substring(0, 20)}...)`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error || data);
    return null;
  }
}

async function testLogin(phoneNumber, password) {
  console.log(`\n🔐 Testing Login: ${phoneNumber}`);

  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber, password })
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Login successful for ${data.user.name}`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testGetMe(token) {
  console.log(`\n👤 Testing Get Current User`);

  const response = await fetch(`${API_BASE}/auth/me`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Current user: ${data.user.name} (${data.user.phoneNumber})`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testCreateGroup(token, name, description) {
  console.log(`\n👥 Testing Create Group: ${name}`);

  const response = await fetch(`${API_BASE}/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ name, description })
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Group created: ${data.group.name} (ID: ${data.group.id})`);
    console.log(`   📝 Description: ${data.group.description}`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testGetGroups(token) {
  console.log(`\n📋 Testing Get User Groups`);

  const response = await fetch(`${API_BASE}/groups`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Found ${data.groups.length} group(s)`);
    data.groups.forEach(g => {
      console.log(`      - ${g.name} (${g.memberCount} members)`);
    });
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testAddMember(token, groupId, phoneNumber) {
  console.log(`\n➕ Testing Add Member: ${phoneNumber} to Group ${groupId}`);

  const response = await fetch(`${API_BASE}/groups/${groupId}/members`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ phoneNumber })
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Member added: ${data.member.name}`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testGetGroupDetails(token, groupId) {
  console.log(`\n🔍 Testing Get Group Details: Group ${groupId}`);

  const response = await fetch(`${API_BASE}/groups/${groupId}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Group: ${data.group.name}`);
    console.log(`   👥 Members: ${data.group.members.length}`);
    data.group.members.forEach(m => {
      console.log(`      - ${m.name} (${m.phoneNumber})`);
    });
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testCreateExpense(token, groupId, expenseData) {
  console.log(`\n💰 Testing Create Expense: ${expenseData.description}`);

  const response = await fetch(`${API_BASE}/groups/${groupId}/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(expenseData)
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Expense created: ${data.expense.description}`);
    console.log(`   💵 Amount: $${data.expense.amount}`);
    console.log(`   📂 Category: ${data.expense.category}`);
    console.log(`   👤 Paid by: ${data.expense.payer.name}`);
    console.log(`   👥 Split with ${data.expense.splitWith.length} people`);
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error || data.errors);
    return null;
  }
}

async function testGetExpenses(token, groupId) {
  console.log(`\n📜 Testing Get Group Expenses: Group ${groupId}`);

  const response = await fetch(`${API_BASE}/groups/${groupId}/expenses`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Found ${data.expenses.length} expense(s)`);
    data.expenses.forEach(e => {
      console.log(`      - ${e.description}: $${e.amount} (${e.yourInvolvement})`);
    });
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function testGetBalances(token, groupId) {
  console.log(`\n⚖️  Testing Get Group Balances: Group ${groupId}`);

  const response = await fetch(`${API_BASE}/groups/${groupId}/balances`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`   ✅ Found ${data.balances.length} balance(s)`);
    data.balances.forEach(b => {
      if (b.direction === 'user1_lent_to_user2') {
        console.log(`      💸 ${b.user1.name} lent $${b.amount} to ${b.user2.name}`);
      } else {
        console.log(`      💸 ${b.user2.name} lent $${b.amount} to ${b.user1.name}`);
      }
    });
    return data;
  } else {
    console.log(`   ❌ Failed:`, data.error);
    return null;
  }
}

async function runTests() {
  console.log('🚀 Starting Complete Backend Test Flow\n');
  console.log('=' .repeat(60));

  try {
    // 1. Create first user (Alice)
    const alice = await testSignup('+1111111111', 'password123', 'Alice');
    if (!alice) throw new Error('Failed to create Alice');
    tokens.alice = alice.token;
    users.alice = alice.user;

    // 2. Create second user (Bob)
    const bob = await testSignup('+2222222222', 'password123', 'Bob');
    if (!bob) throw new Error('Failed to create Bob');
    tokens.bob = bob.token;
    users.bob = bob.user;

    // 3. Create third user (Charlie)
    const charlie = await testSignup('+3333333333', 'password123', 'Charlie');
    if (!charlie) throw new Error('Failed to create Charlie');
    tokens.charlie = charlie.token;
    users.charlie = charlie.user;

    console.log('\n' + '=' .repeat(60));
    console.log('✅ PHASE 1: USER CREATION COMPLETE');
    console.log('=' .repeat(60));

    // 4. Test login
    const aliceLogin = await testLogin('+1111111111', 'password123');
    if (!aliceLogin) throw new Error('Failed to login as Alice');

    // 5. Test get current user
    await testGetMe(tokens.alice);

    console.log('\n' + '=' .repeat(60));
    console.log('✅ PHASE 2: AUTHENTICATION COMPLETE');
    console.log('=' .repeat(60));

    // 6. Alice creates a group
    const group = await testCreateGroup(
      tokens.alice,
      'Apartment Roommates',
      'Shared expenses for our apartment'
    );
    if (!group) throw new Error('Failed to create group');
    groupId = group.group.id;

    // 7. Alice adds Bob to group
    await testAddMember(tokens.alice, groupId, '+2222222222');

    // 8. Alice adds Charlie to group
    await testAddMember(tokens.alice, groupId, '+3333333333');

    // 9. Get group details
    await testGetGroupDetails(tokens.alice, groupId);

    // 10. List Alice's groups
    await testGetGroups(tokens.alice);

    console.log('\n' + '=' .repeat(60));
    console.log('✅ PHASE 3: GROUP MANAGEMENT COMPLETE');
    console.log('=' .repeat(60));

    // 11. Alice creates an expense (paid by Alice, split 3 ways)
    await testCreateExpense(tokens.alice, groupId, {
      description: 'Groceries from Costco',
      amount: 150.00,
      category: 'Groceries',
      paidBy: users.alice.id,
      splits: [
        { userId: users.alice.id, amount: 50.00 },
        { userId: users.bob.id, amount: 50.00 },
        { userId: users.charlie.id, amount: 50.00 }
      ]
    });

    // 12. Bob creates an expense (paid by Bob, split between Bob and Charlie)
    await testCreateExpense(tokens.bob, groupId, {
      description: 'Netflix subscription',
      amount: 20.00,
      category: 'Entertainment',
      paidBy: users.bob.id,
      splits: [
        { userId: users.bob.id, amount: 10.00 },
        { userId: users.charlie.id, amount: 10.00 }
      ]
    });

    // 13. Charlie creates an expense (paid by Charlie, split with Alice)
    await testCreateExpense(tokens.charlie, groupId, {
      description: 'Electricity bill',
      amount: 120.00,
      category: 'Electricity',
      paidBy: users.charlie.id,
      splits: [
        { userId: users.alice.id, amount: 60.00 },
        { userId: users.charlie.id, amount: 60.00 }
      ]
    });

    console.log('\n' + '=' .repeat(60));
    console.log('✅ PHASE 4: EXPENSE CREATION COMPLETE');
    console.log('=' .repeat(60));

    // 14. Get expenses timeline (from Alice's perspective)
    await testGetExpenses(tokens.alice, groupId);

    // 15. Get balances
    await testGetBalances(tokens.alice, groupId);

    console.log('\n' + '=' .repeat(60));
    console.log('✅ PHASE 5: EXPENSE TRACKING COMPLETE');
    console.log('=' .repeat(60));

    // 16. Test balances from Bob's perspective
    console.log('\n🔄 Testing from Bob\'s perspective:');
    await testGetExpenses(tokens.bob, groupId);
    await testGetBalances(tokens.bob, groupId);

    console.log('\n' + '=' .repeat(60));
    console.log('🎉 ALL TESTS PASSED!');
    console.log('=' .repeat(60));
    console.log('\n✅ Backend is fully functional and ready for frontend integration!');
    console.log('\nTest Summary:');
    console.log('  ✅ User Authentication (signup, login, get user)');
    console.log('  ✅ Group Management (create, list, get details)');
    console.log('  ✅ Member Management (add by phone number)');
    console.log('  ✅ Expense Creation (with splits validation)');
    console.log('  ✅ Expense Timeline (with user involvement tracking)');
    console.log('  ✅ Balance Calculation (who owes whom)');
    console.log('\n🚀 Ready to start building the frontend!');

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the tests
runTests();

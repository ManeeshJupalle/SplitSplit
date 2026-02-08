import { Expense, ExpenseSplit, Group, GroupMember, User, Settlement } from '../models/index.js';

// Calculate simplified debts using the min-cash-flow algorithm
export async function getSimplifiedDebts(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Get all members
    const group = await Group.findByPk(groupId, {
      include: [{ model: User, as: 'members', attributes: ['id', 'name', 'phoneNumber', 'email'] }]
    });

    const members = group.members || [];
    const memberIds = members.map(m => m.id);
    const memberMap = {};
    const memberDetails = {};
    members.forEach(m => {
      memberMap[m.id] = m.name;
      memberDetails[m.id] = { name: m.name, phone: m.phoneNumber, email: m.email };
    });

    // Calculate net balance for each member
    const netBalance = {};
    memberIds.forEach(id => { netBalance[id] = 0; });

    // Get all expenses
    const expenses = await Expense.findAll({
      where: { groupId },
      include: [{
        model: User,
        as: 'splitWith',
        through: { attributes: ['amountOwed', 'settled'] }
      }]
    });

    // Calculate balances from expenses
    for (const expense of expenses) {
      const payerId = expense.paidBy;
      const amount = parseFloat(expense.amount);

      // Payer gets credit for the full amount
      if (netBalance[payerId] !== undefined) {
        netBalance[payerId] += amount;
      }

      // Each person who owes deducts their share
      if (expense.splitWith) {
        for (const user of expense.splitWith) {
          const owed = parseFloat(user.ExpenseSplit?.amountOwed || 0);
          if (!user.ExpenseSplit?.settled && netBalance[user.id] !== undefined) {
            netBalance[user.id] -= owed;
          }
        }
      }
    }

    // Get existing settlements
    const settlements = await Settlement.findAll({
      where: { groupId }
    });

    // Adjust for settlements
    for (const settlement of settlements) {
      const amount = parseFloat(settlement.amount);
      if (netBalance[settlement.payerId] !== undefined) {
        netBalance[settlement.payerId] -= amount;
      }
      if (netBalance[settlement.payeeId] !== undefined) {
        netBalance[settlement.payeeId] += amount;
      }
    }

    // Simplify debts using min-cash-flow algorithm
    const simplifiedTransactions = minCashFlow(netBalance, memberMap, memberDetails);

    // Also return individual balances
    const balances = memberIds.map(id => ({
      userId: id,
      userName: memberMap[id],
      balance: Math.round(netBalance[id] * 100) / 100
    }));

    res.json({
      balances,
      simplifiedTransactions,
      summary: {
        totalTransactionsNeeded: simplifiedTransactions.length,
        originalTransactions: expenses.length
      }
    });
  } catch (error) {
    console.error('Simplify debts error:', error);
    res.status(500).json({ error: 'Failed to calculate simplified debts' });
  }
}

// Create a settlement (record payment)
export async function createSettlement(req, res) {
  try {
    const { groupId } = req.params;
    const { payeeId, amount, note, paymentMethod, paymentProof } = req.body;
    const payerId = req.user.id;

    if (!payeeId || !amount || amount <= 0) {
      return res.status(400).json({ error: 'Payee and positive amount are required' });
    }

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId: payerId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    // Check payee is also a member
    const payeeMember = await GroupMember.findOne({
      where: { groupId, userId: payeeId }
    });

    if (!payeeMember) {
      return res.status(400).json({ error: 'Payee is not a member of this group' });
    }

    // Create settlement
    const settlement = await Settlement.create({
      groupId,
      payerId,
      payeeId,
      amount: parseFloat(amount),
      note: note || null,
      paymentMethod: paymentMethod || null,
      paymentProof: paymentProof || null,
      settledAt: new Date()
    });

    // Get payer and payee details
    const payer = await User.findByPk(payerId, { attributes: ['id', 'name'] });
    const payee = await User.findByPk(payeeId, { attributes: ['id', 'name'] });

    res.status(201).json({
      message: 'Settlement recorded successfully',
      settlement: {
        id: settlement.id,
        amount: settlement.amount,
        payer: { id: payer.id, name: payer.name },
        payee: { id: payee.id, name: payee.name },
        note: settlement.note,
        paymentMethod: settlement.paymentMethod,
        settledAt: settlement.settledAt
      }
    });
  } catch (error) {
    console.error('Create settlement error:', error);
    res.status(500).json({ error: 'Failed to record settlement' });
  }
}

// Get settlements for a group
export async function getGroupSettlements(req, res) {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // Check membership
    const isMember = await GroupMember.findOne({
      where: { groupId, userId }
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const settlements = await Settlement.findAll({
      where: { groupId },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] },
        { model: User, as: 'payee', attributes: ['id', 'name'] }
      ],
      order: [['settledAt', 'DESC']]
    });

    res.json({ settlements });
  } catch (error) {
    console.error('Get settlements error:', error);
    res.status(500).json({ error: 'Failed to fetch settlements' });
  }
}

// Min-Cash-Flow Algorithm to minimize number of transactions
function minCashFlow(netBalance, memberMap, memberDetails) {
  const transactions = [];

  // Create arrays of creditors and debtors
  const creditors = []; // People who are owed money (positive balance)
  const debtors = [];   // People who owe money (negative balance)

  for (const [userId, balance] of Object.entries(netBalance)) {
    const roundedBalance = Math.round(balance * 100) / 100;
    if (roundedBalance > 0.01) {
      creditors.push({ userId: parseInt(userId), amount: roundedBalance });
    } else if (roundedBalance < -0.01) {
      debtors.push({ userId: parseInt(userId), amount: Math.abs(roundedBalance) });
    }
  }

  // Sort by amount (largest first for efficiency)
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  // Match debtors with creditors
  let i = 0, j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const amount = Math.min(debtor.amount, creditor.amount);

    if (amount > 0.01) {
      const creditorDetails = memberDetails[creditor.userId] || {};
      transactions.push({
        from: {
          userId: debtor.userId,
          name: memberMap[debtor.userId]
        },
        to: {
          userId: creditor.userId,
          name: memberMap[creditor.userId],
          phone: creditorDetails.phone,
          email: creditorDetails.email
        },
        amount: Math.round(amount * 100) / 100,
        paymentLinks: generatePaymentLinks(amount, memberMap[creditor.userId], creditorDetails)
      });
    }

    debtor.amount -= amount;
    creditor.amount -= amount;

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return transactions;
}

// Generate payment links for various payment methods
function generatePaymentLinks(amount, recipientName, recipientDetails) {
  const links = {};
  const amountFormatted = amount.toFixed(2);
  const note = encodeURIComponent(`SplitSplit payment to ${recipientName}`);

  // Venmo (if phone available)
  if (recipientDetails.phone) {
    const phone = recipientDetails.phone.replace(/[^0-9]/g, '');
    links.venmo = `venmo://paycharge?txn=pay&recipients=${phone}&amount=${amountFormatted}&note=${note}`;
  }

  // PayPal (if email available)
  if (recipientDetails.email) {
    links.paypal = `https://www.paypal.com/paypalme/${encodeURIComponent(recipientDetails.email)}/${amountFormatted}`;
  }

  // Cash App placeholder
  links.cashapp = `https://cash.app/$cashtag/${amountFormatted}`;

  // UPI (India) - generic format
  if (recipientDetails.phone) {
    const upiId = `${recipientDetails.phone}@upi`;
    links.upi = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(recipientName)}&am=${amountFormatted}&cu=INR&tn=${note}`;
  }

  // Generic bank transfer message
  links.message = `Hi ${recipientName}, I'm sending you $${amountFormatted} for our shared expenses via SplitSplit.`;

  return links;
}

export default {
  getSimplifiedDebts,
  createSettlement,
  getGroupSettlements
};

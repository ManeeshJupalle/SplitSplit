import { Expense, ExpenseSplit, Group, GroupMember, User } from '../models/index.js';

// Export expenses to CSV
export async function exportToCSV(req, res) {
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

    const group = await Group.findByPk(groupId);
    const expenses = await Expense.findAll({
      where: { groupId },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] },
        {
          model: User,
          as: 'splitWith',
          through: { attributes: ['amountOwed', 'settled'] }
        }
      ],
      order: [['expenseDate', 'DESC']]
    });

    // Generate CSV content
    let csv = 'Date,Description,Category,Amount,Paid By,Split With\n';

    for (const expense of expenses) {
      const splitWithNames = expense.splitWith?.map(u => u.name).join('; ') || '';
      const row = [
        expense.expenseDate,
        `"${expense.description.replace(/"/g, '""')}"`,
        expense.category,
        expense.amount.toFixed(2),
        expense.payer?.name || 'Unknown',
        `"${splitWithNames}"`
      ].join(',');
      csv += row + '\n';
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${group.name}-expenses.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Export CSV error:', error);
    res.status(500).json({ error: 'Failed to export expenses' });
  }
}

// Export expenses to JSON (can be used for PDF generation on client)
export async function exportToJSON(req, res) {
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

    const group = await Group.findByPk(groupId, {
      include: [{ model: User, as: 'members', attributes: ['id', 'name', 'phoneNumber'] }]
    });

    const expenses = await Expense.findAll({
      where: { groupId },
      include: [
        { model: User, as: 'payer', attributes: ['id', 'name'] },
        {
          model: User,
          as: 'splitWith',
          through: { attributes: ['amountOwed', 'settled'] }
        }
      ],
      order: [['expenseDate', 'DESC']]
    });

    // Calculate totals
    const totalExpenses = expenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);
    const expensesByCategory = {};
    expenses.forEach(e => {
      if (!expensesByCategory[e.category]) {
        expensesByCategory[e.category] = 0;
      }
      expensesByCategory[e.category] += parseFloat(e.amount);
    });

    res.json({
      group: {
        id: group.id,
        name: group.name,
        description: group.description,
        memberCount: group.members?.length || 0
      },
      summary: {
        totalExpenses,
        expenseCount: expenses.length,
        expensesByCategory,
        exportDate: new Date().toISOString()
      },
      expenses: expenses.map(e => ({
        id: e.id,
        date: e.expenseDate,
        description: e.description,
        category: e.category,
        amount: parseFloat(e.amount),
        paidBy: e.payer?.name || 'Unknown',
        splitWith: e.splitWith?.map(u => ({
          name: u.name,
          amountOwed: parseFloat(u.ExpenseSplit?.amountOwed || 0),
          settled: u.ExpenseSplit?.settled || false
        })) || []
      }))
    });
  } catch (error) {
    console.error('Export JSON error:', error);
    res.status(500).json({ error: 'Failed to export expenses' });
  }
}

export default {
  exportToCSV,
  exportToJSON
};

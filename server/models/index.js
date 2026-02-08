import User from './User.js';
import Group from './Group.js';
import GroupMember from './GroupMember.js';
import Expense from './Expense.js';
import ExpenseSplit from './ExpenseSplit.js';
import Settlement from './Settlement.js';
import ExpenseComment from './ExpenseComment.js';
import RecurringExpense from './RecurringExpense.js';
import ExpenseAttachment from './ExpenseAttachment.js';
import Currency from './Currency.js';
import UserCategory from './UserCategory.js';
import Budget from './Budget.js';
import Otp from './Otp.js';
import ExpenseHistory from './ExpenseHistory.js';

// Define associations

// User <-> Group (through GroupMember)
User.belongsToMany(Group, {
  through: GroupMember,
  foreignKey: 'userId',
  as: 'groups'
});

Group.belongsToMany(User, {
  through: GroupMember,
  foreignKey: 'groupId',
  as: 'members'
});

// Group creator
Group.belongsTo(User, {
  foreignKey: 'createdBy',
  as: 'creator'
});

// GroupMember <-> User direct association
GroupMember.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

User.hasMany(GroupMember, {
  foreignKey: 'userId',
  as: 'memberships'
});

// Expense belongs to Group
Expense.belongsTo(Group, {
  foreignKey: 'groupId',
  as: 'group'
});

Group.hasMany(Expense, {
  foreignKey: 'groupId',
  as: 'expenses'
});

// Expense paid by User
Expense.belongsTo(User, {
  foreignKey: 'paidBy',
  as: 'payer'
});

User.hasMany(Expense, {
  foreignKey: 'paidBy',
  as: 'paidExpenses'
});

// Expense <-> User (through ExpenseSplit)
Expense.belongsToMany(User, {
  through: ExpenseSplit,
  foreignKey: 'expenseId',
  as: 'splitWith'
});

User.belongsToMany(Expense, {
  through: ExpenseSplit,
  foreignKey: 'userId',
  as: 'sharedExpenses'
});

// ExpenseSplit associations
ExpenseSplit.belongsTo(Expense, {
  foreignKey: 'expenseId',
  as: 'expense'
});

ExpenseSplit.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

Expense.hasMany(ExpenseSplit, {
  foreignKey: 'expenseId',
  as: 'splits'
});

// Settlement associations
Settlement.belongsTo(Group, {
  foreignKey: 'groupId',
  as: 'group'
});

Settlement.belongsTo(User, {
  foreignKey: 'payerId',
  as: 'payer'
});

Settlement.belongsTo(User, {
  foreignKey: 'payeeId',
  as: 'payee'
});

Group.hasMany(Settlement, {
  foreignKey: 'groupId',
  as: 'settlements'
});

// ExpenseComment associations
ExpenseComment.belongsTo(Expense, {
  foreignKey: 'expenseId',
  as: 'expense'
});

ExpenseComment.belongsTo(User, {
  foreignKey: 'userId',
  as: 'author'
});

Expense.hasMany(ExpenseComment, {
  foreignKey: 'expenseId',
  as: 'comments'
});

// RecurringExpense associations
RecurringExpense.belongsTo(Group, {
  foreignKey: 'groupId',
  as: 'group'
});

RecurringExpense.belongsTo(User, {
  foreignKey: 'paidBy',
  as: 'payer'
});

RecurringExpense.belongsTo(User, {
  foreignKey: 'createdBy',
  as: 'creator'
});

Group.hasMany(RecurringExpense, {
  foreignKey: 'groupId',
  as: 'recurringExpenses'
});

// ExpenseAttachment associations
ExpenseAttachment.belongsTo(Expense, {
  foreignKey: 'expenseId',
  as: 'expense'
});

ExpenseAttachment.belongsTo(User, {
  foreignKey: 'uploadedBy',
  as: 'uploader'
});

Expense.hasMany(ExpenseAttachment, {
  foreignKey: 'expenseId',
  as: 'attachments'
});

// UserCategory associations
UserCategory.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

User.hasMany(UserCategory, {
  foreignKey: 'userId',
  as: 'customCategories'
});

// Budget associations
Budget.belongsTo(Group, {
  foreignKey: 'groupId',
  as: 'group'
});

Budget.belongsTo(User, {
  foreignKey: 'createdBy',
  as: 'creator'
});

Group.hasMany(Budget, {
  foreignKey: 'groupId',
  as: 'budgets'
});

// ExpenseHistory associations
ExpenseHistory.belongsTo(Expense, {
  foreignKey: 'expenseId',
  as: 'expense'
});

ExpenseHistory.belongsTo(User, {
  foreignKey: 'changedBy',
  as: 'changedByUser'
});

Expense.hasMany(ExpenseHistory, {
  foreignKey: 'expenseId',
  as: 'history'
});

// Export all models
export {
  User,
  Group,
  GroupMember,
  Expense,
  ExpenseSplit,
  Settlement,
  ExpenseComment,
  RecurringExpense,
  ExpenseAttachment,
  Currency,
  UserCategory,
  Budget,
  Otp,
  ExpenseHistory
};

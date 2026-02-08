import axios from 'axios';

const API_BASE_URL = 'http://localhost:3001/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// ============================================================================
// AUTH API
// ============================================================================

export interface SignupData {
  phoneNumber: string;
  password: string;
  name: string;
  email: string;
}

export interface LoginData {
  phoneNumber: string;
  password: string;
}

export interface VerifyOtpData {
  email: string;
  otp: string;
}

export interface ResendOtpData {
  email: string;
}

export interface User {
  id: number;
  phoneNumber: string;
  name: string;
  email?: string;
  isVerified?: boolean;
}

export interface AuthResponse {
  message: string;
  token: string;
  user: User;
}

export interface SignupResponse {
  message: string;
  requiresVerification: boolean;
  email: string;
}

export interface LoginErrorResponse {
  error: string;
  requiresVerification?: boolean;
  email?: string;
}

export const authAPI = {
  signup: async (data: SignupData): Promise<SignupResponse> => {
    const response = await api.post('/auth/signup', data);
    return response.data;
  },

  login: async (data: LoginData): Promise<AuthResponse> => {
    const response = await api.post('/auth/login', data);
    return response.data;
  },

  verifyOtp: async (data: VerifyOtpData): Promise<AuthResponse> => {
    const response = await api.post('/auth/verify-otp', data);
    return response.data;
  },

  resendOtp: async (data: ResendOtpData): Promise<{ message: string; email: string }> => {
    const response = await api.post('/auth/resend-otp', data);
    return response.data;
  },

  getCurrentUser: async (): Promise<{ user: User }> => {
    const response = await api.get('/auth/me');
    return response.data;
  },
};

// ============================================================================
// GROUPS API
// ============================================================================

export interface Group {
  id: number;
  name: string;
  description?: string;
  createdBy: number;
  memberCount: number;
  yourBalance: number;
  members?: GroupMember[];
  creator?: User;
}

export interface GroupMember {
  id: number;
  name: string;
  phoneNumber: string;
}

export interface CreateGroupData {
  name: string;
  description?: string;
}

export const groupsAPI = {
  create: async (data: CreateGroupData): Promise<{ message: string; group: Group }> => {
    const response = await api.post('/groups', data);
    return response.data;
  },

  getAll: async (): Promise<{ groups: Group[] }> => {
    const response = await api.get('/groups');
    return response.data;
  },

  getById: async (id: number): Promise<{ group: Group }> => {
    const response = await api.get(`/groups/${id}`);
    return response.data;
  },

  update: async (id: number, data: Partial<CreateGroupData>): Promise<{ message: string; group: Group }> => {
    const response = await api.put(`/groups/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<{ message: string }> => {
    const response = await api.delete(`/groups/${id}`);
    return response.data;
  },

  addMember: async (groupId: number, phoneNumber: string): Promise<{ message: string; member: User }> => {
    const response = await api.post(`/groups/${groupId}/members`, { phoneNumber });
    return response.data;
  },

  removeMember: async (groupId: number, userId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/groups/${groupId}/members/${userId}`);
    return response.data;
  },
};

// ============================================================================
// EXPENSES API
// ============================================================================

export interface ExpenseSplit {
  userId: number;
  amount: number;
  shares?: number;
}

export interface CreateExpenseData {
  description: string;
  amount: number;
  category?: string;
  currency?: string;
  paidBy?: number;
  splits: ExpenseSplit[];
  expenseDate?: string;
  receiptImageUrl?: string;
}

export interface Expense {
  id: number;
  groupId: number;
  description: string;
  amount: number;
  category: string;
  paidBy: number;
  expenseDate: string;
  date: string; // Alias for expenseDate
  receiptImageUrl?: string;
  payer: User;
  splits?: ExpenseSplit[];
  splitWith: Array<User & { ExpenseSplit: { amountOwed: number; settled: boolean } }>;
  yourInvolvement: 'you_lent' | 'you_borrowed' | 'you_paid_and_owe' | 'not_involved';
  yourAmount: number;
}

export interface Balance {
  userId: number;
  userName: string;
  balance: number;
}

export const expensesAPI = {
  create: async (groupId: number, data: CreateExpenseData): Promise<{ message: string; expense: Expense }> => {
    const response = await api.post(`/groups/${groupId}/expenses`, data);
    return response.data;
  },

  getGroupExpenses: async (groupId: number, params?: { limit?: number; offset?: number; startDate?: string; endDate?: string }): Promise<{ expenses: Expense[] }> => {
    const response = await api.get(`/groups/${groupId}/expenses`, { params });
    return response.data;
  },

  getById: async (id: number): Promise<{ expense: Expense }> => {
    const response = await api.get(`/expenses/${id}`);
    return response.data;
  },

  update: async (id: number, data: Partial<CreateExpenseData>): Promise<{ message: string; expense: Expense }> => {
    const response = await api.put(`/expenses/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<{ message: string }> => {
    const response = await api.delete(`/expenses/${id}`);
    return response.data;
  },

  getGroupBalances: async (groupId: number): Promise<{ balances: Balance[] }> => {
    const response = await api.get(`/groups/${groupId}/balances`);
    return response.data;
  },
};

// ============================================================================
// COMMENTS API
// ============================================================================

export interface Comment {
  id: number;
  expenseId: number;
  userId: number;
  content: string;
  createdAt: string;
  author: {
    id: number;
    name: string;
  };
}

export const commentsAPI = {
  getComments: async (expenseId: number): Promise<{ comments: Comment[] }> => {
    const response = await api.get(`/expenses/${expenseId}/comments`);
    return response.data;
  },

  addComment: async (expenseId: number, content: string): Promise<{ message: string; comment: Comment }> => {
    const response = await api.post(`/expenses/${expenseId}/comments`, { content });
    return response.data;
  },

  updateComment: async (commentId: number, content: string): Promise<{ message: string; comment: Comment }> => {
    const response = await api.put(`/comments/${commentId}`, { content });
    return response.data;
  },

  deleteComment: async (commentId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/comments/${commentId}`);
    return response.data;
  },
};

// ============================================================================
// RECURRING EXPENSES API
// ============================================================================

export interface RecurringExpense {
  id: number;
  groupId: number;
  description: string;
  amount: number;
  category: string;
  paidBy: number;
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  startDate: string;
  endDate?: string;
  nextDueDate: string;
  splitType: 'equal' | 'custom' | 'percentage';
  splitData?: Array<{ userId: number; amount: number }>;
  isActive: boolean;
  payer?: { id: number; name: string };
  creator?: { id: number; name: string };
}

export interface CreateRecurringExpenseData {
  description: string;
  amount: number;
  category?: string;
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  startDate: string;
  endDate?: string;
  splitType?: 'equal' | 'custom' | 'percentage';
  splitData?: Array<{ userId: number; amount: number }>;
}

export const recurringExpensesAPI = {
  create: async (groupId: number, data: CreateRecurringExpenseData): Promise<{ message: string; recurringExpense: RecurringExpense }> => {
    const response = await api.post(`/groups/${groupId}/recurring-expenses`, data);
    return response.data;
  },

  getGroupRecurringExpenses: async (groupId: number): Promise<{ recurringExpenses: RecurringExpense[] }> => {
    const response = await api.get(`/groups/${groupId}/recurring-expenses`);
    return response.data;
  },

  update: async (id: number, data: Partial<CreateRecurringExpenseData & { isActive: boolean }>): Promise<{ message: string; recurringExpense: RecurringExpense }> => {
    const response = await api.put(`/recurring-expenses/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<{ message: string }> => {
    const response = await api.delete(`/recurring-expenses/${id}`);
    return response.data;
  },

  processDue: async (): Promise<{ message: string; expenses: Expense[] }> => {
    const response = await api.post('/recurring-expenses/process');
    return response.data;
  },
};

// ============================================================================
// ATTACHMENTS API
// ============================================================================

export interface Attachment {
  id: number;
  expenseId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedBy: number;
  createdAt: string;
  uploader?: { id: number; name: string };
}

export interface GalleryAttachment extends Attachment {
  expense?: {
    id: number;
    description: string;
    expenseDate: string;
    amount: number;
  };
}

export const attachmentsAPI = {
  getAttachments: async (expenseId: number): Promise<{ attachments: Attachment[] }> => {
    const response = await api.get(`/expenses/${expenseId}/attachments`);
    return response.data;
  },

  getGroupAttachments: async (groupId: number): Promise<{ attachments: GalleryAttachment[] }> => {
    const response = await api.get(`/groups/${groupId}/attachments`);
    return response.data;
  },

  uploadAttachment: async (expenseId: number, file: File): Promise<{ message: string; attachment: Attachment }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/expenses/${expenseId}/attachments`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  getAttachmentUrl: (attachmentId: number): string => {
    return `${API_BASE_URL}/attachments/${attachmentId}`;
  },

  deleteAttachment: async (attachmentId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/attachments/${attachmentId}`);
    return response.data;
  },
};

// ============================================================================
// AI API (Existing functionality)
// ============================================================================

export interface AIParsedExpense {
  description: string;
  amount: number;
  category: string;
  date: string;
  paidBy: string | null;
  paidById: number | null;
  splitType: 'equal' | 'custom' | 'exclude';
  splitDetails: {
    type: string;
    excludeMembers?: string[];
    excludeMemberIds?: number[];
    customAmounts?: Record<number, number>;
  };
  confidence: number;
  suggestions: string[];
}

export interface AIParseExpenseResponse {
  success: boolean;
  expense: AIParsedExpense;
  members: Array<{ id: number; name: string }>;
}

export interface ItemSuggestion {
  userId: number;
  name: string;
  confidence: number;
  count?: number;
  aiReason?: string;
  isAISuggestion?: boolean;
}

export interface ItemSuggestionsResponse {
  success: boolean;
  suggestions: Array<{
    itemId: number;
    itemName: string;
    suggestions: ItemSuggestion[];
  }>;
  members: Array<{ id: number; name: string }>;
}

export const aiAPI = {
  parseReceipt: async (formData: FormData): Promise<any> => {
    const response = await api.post('/parse-receipt', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  processCommand: async (command: string): Promise<any> => {
    const response = await api.post('/process-command', { command });
    return response.data;
  },

  parseExpenseText: async (text: string, groupId?: number): Promise<AIParseExpenseResponse> => {
    const response = await api.post('/ai/parse-expense', { text, groupId });
    return response.data;
  },

  getItemSuggestions: async (items: Array<{ name: string; price: number }>, groupId: number): Promise<ItemSuggestionsResponse> => {
    const response = await api.post('/ai/item-suggestions', { items, groupId });
    return response.data;
  },

  learnAssignments: async (items: Array<{ name: string }>, assignments: Record<number, number[]>, groupId: number): Promise<void> => {
    await api.post('/ai/learn-assignments', { items, assignments, groupId });
  },
};

// ============================================================================
// EXPORT API
// ============================================================================

export const exportAPI = {
  exportToCSV: async (groupId: number): Promise<Blob> => {
    const response = await api.get(`/groups/${groupId}/export/csv`, {
      responseType: 'blob',
    });
    return response.data;
  },

  exportToJSON: async (groupId: number): Promise<any> => {
    const response = await api.get(`/groups/${groupId}/export/json`);
    return response.data;
  },
};

// ============================================================================
// BUDGET API
// ============================================================================

export interface Budget {
  id: number;
  groupId: number;
  category: string | null;
  budgetAmount: number;
  period: 'weekly' | 'monthly' | 'yearly';
  startDate: string;
  endDate: string | null;
  alertThreshold: number;
  isActive: boolean;
  spent?: number;
  remaining?: number;
  percentUsed?: number;
  isOverBudget?: boolean;
  isNearLimit?: boolean;
  creator?: { id: number; name: string };
}

export interface BudgetImpact {
  budgetId: number;
  category: string;
  budgetAmount: number;
  currentSpent: number;
  projectedSpent: number;
  currentPercent: number;
  projectedPercent: number;
  willExceed: boolean;
  willTriggerWarning: boolean;
  remaining: number;
  message: string;
}

export interface BudgetAlert {
  budgetId: number;
  groupId: number;
  groupName: string;
  category: string;
  budgetAmount: number;
  spent: number;
  percentUsed: number;
  isOverBudget: boolean;
  alertType: 'over' | 'warning';
}

export interface WeeklyDigest {
  period: { start: string; end: string };
  summary: { totalSpent: number; expenseCount: number; groupCount: number };
  byGroup: Array<{ groupId: number; groupName: string; total: number; count: number }>;
  byCategory: Array<{ category: string; total: number }>;
  budgetStatus: Array<{
    groupId: number;
    groupName: string;
    category: string;
    budgetAmount: number;
    spent: number;
    percentUsed: number;
    status: 'over' | 'warning' | 'ok';
  }>;
}

export const budgetsAPI = {
  create: async (groupId: number, data: Partial<Budget>): Promise<{ message: string; budget: Budget }> => {
    const response = await api.post(`/groups/${groupId}/budgets`, data);
    return response.data;
  },

  getGroupBudgets: async (groupId: number): Promise<{ budgets: Budget[] }> => {
    const response = await api.get(`/groups/${groupId}/budgets`);
    return response.data;
  },

  update: async (budgetId: number, data: Partial<Budget>): Promise<{ message: string; budget: Budget }> => {
    const response = await api.put(`/budgets/${budgetId}`, data);
    return response.data;
  },

  delete: async (budgetId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/budgets/${budgetId}`);
    return response.data;
  },

  getAlerts: async (): Promise<{ alerts: BudgetAlert[] }> => {
    const response = await api.get('/budgets/alerts');
    return response.data;
  },

  checkImpact: async (groupId: number, amount: number, category?: string): Promise<{ hasImpact: boolean; impacts: BudgetImpact[] }> => {
    const response = await api.post(`/groups/${groupId}/budgets/check-impact`, { amount, category });
    return response.data;
  },

  getWeeklyDigest: async (): Promise<WeeklyDigest> => {
    const response = await api.get('/budgets/weekly-digest');
    return response.data;
  },
};

// ============================================================================
// TRUST & SAFETY API
// ============================================================================

export interface OutlierAlert {
  type: string;
  message: string;
  severity: 'low' | 'medium' | 'high';
}

export interface OutlierCheckResult {
  isOutlier: boolean;
  alerts?: OutlierAlert[];
  stats?: {
    groupMean: string;
    groupStdDev: string;
    zScore: string;
    categoryMean: string;
  };
}

export interface ExpenseHistoryEntry {
  id: number;
  action: 'created' | 'updated' | 'deleted' | 'restored' | 'approved' | 'rejected';
  changedBy: { id: number; name: string } | null;
  previousValues: Record<string, any> | null;
  newValues: Record<string, any> | null;
  note: string | null;
  createdAt: string;
}

export const trustAPI = {
  checkOutlier: async (groupId: number, amount: number, category?: string): Promise<OutlierCheckResult> => {
    const response = await api.post('/trust/check-outlier', { groupId, amount, category });
    return response.data;
  },

  getExpenseHistory: async (expenseId: number): Promise<{ history: ExpenseHistoryEntry[] }> => {
    const response = await api.get(`/expenses/${expenseId}/history`);
    return response.data;
  },

  softDeleteExpense: async (expenseId: number): Promise<{ message: string }> => {
    const response = await api.post(`/expenses/${expenseId}/soft-delete`);
    return response.data;
  },

  restoreExpense: async (expenseId: number): Promise<{ message: string }> => {
    const response = await api.post(`/expenses/${expenseId}/restore`);
    return response.data;
  },

  updateMemberRole: async (groupId: number, userId: number, role: 'owner' | 'admin' | 'member'): Promise<{ message: string }> => {
    const response = await api.put(`/groups/${groupId}/members/${userId}/role`, { role });
    return response.data;
  },

  checkPermission: async (groupId: number, role?: string): Promise<{ allowed: boolean; role?: string; reason?: string }> => {
    const response = await api.get(`/groups/${groupId}/permission`, { params: { role } });
    return response.data;
  },
};

// ============================================================================
// SIMPLIFY DEBTS API
// ============================================================================

export interface PaymentLinks {
  venmo?: string;
  paypal?: string;
  cashapp?: string;
  upi?: string;
  message?: string;
}

export interface SimplifiedTransaction {
  from: { userId: number; name: string };
  to: { userId: number; name: string; phone?: string; email?: string };
  amount: number;
  paymentLinks?: PaymentLinks;
}

export interface SimplifiedDebts {
  balances: Array<{ userId: number; userName: string; balance: number }>;
  simplifiedTransactions: SimplifiedTransaction[];
  summary: { totalTransactionsNeeded: number; originalTransactions: number };
}

export interface Settlement {
  id: number;
  amount: number;
  payer: { id: number; name: string };
  payee: { id: number; name: string };
  note?: string;
  paymentMethod?: string;
  settledAt: string;
}

export interface CreateSettlementData {
  payeeId: number;
  amount: number;
  note?: string;
  paymentMethod?: string;
  paymentProof?: string;
}

export const simplifyDebtsAPI = {
  getSimplifiedDebts: async (groupId: number): Promise<SimplifiedDebts> => {
    const response = await api.get(`/groups/${groupId}/simplify-debts`);
    return response.data;
  },

  createSettlement: async (groupId: number, data: CreateSettlementData): Promise<{ message: string; settlement: Settlement }> => {
    const response = await api.post(`/groups/${groupId}/settlements`, data);
    return response.data;
  },

  getSettlements: async (groupId: number): Promise<{ settlements: Settlement[] }> => {
    const response = await api.get(`/groups/${groupId}/settlements`);
    return response.data;
  },
};

// ============================================================================
// ACTIVITY FEED API
// ============================================================================

export interface Activity {
  id: string;
  type: 'expense' | 'comment' | 'settlement';
  timestamp: string;
  group: { id: number; name: string };
  user: { id: number; name: string };
  data: any;
  message: string;
}

export interface ActivityFeed {
  activities: Activity[];
  hasMore: boolean;
}

export const activityAPI = {
  getActivityFeed: async (params?: { limit?: number; offset?: number }): Promise<ActivityFeed> => {
    const response = await api.get('/activity', { params });
    return response.data;
  },

  getGroupActivity: async (groupId: number, params?: { limit?: number; offset?: number }): Promise<ActivityFeed> => {
    const response = await api.get(`/groups/${groupId}/activity`, { params });
    return response.data;
  },
};

// ============================================================================
// CURRENCY API
// ============================================================================

export interface Currency {
  id: number;
  code: string;
  name: string;
  symbol: string;
  exchangeRate: number;
  lastUpdated: string;
}

export interface CurrencyConversion {
  originalAmount: number;
  originalCurrency: string;
  convertedAmount: number;
  targetCurrency: string;
  exchangeRate: number;
}

export const currencyAPI = {
  getCurrencies: async (): Promise<{ currencies: Currency[] }> => {
    const response = await api.get('/currencies');
    return response.data;
  },

  convertCurrency: async (amount: number, fromCurrency: string, toCurrency: string): Promise<CurrencyConversion> => {
    const response = await api.post('/currencies/convert', { amount, fromCurrency, toCurrency });
    return response.data;
  },

  updateExchangeRates: async (rates: Record<string, number>): Promise<{ message: string }> => {
    const response = await api.put('/currencies/rates', { rates });
    return response.data;
  },
};

// ============================================================================
// CATEGORIES API
// ============================================================================

export interface Category {
  id: number | string;
  name: string;
  icon: string;
  color: string;
  isCustom: boolean;
}

export const categoriesAPI = {
  getCategories: async (): Promise<{ categories: Category[] }> => {
    const response = await api.get('/categories');
    return response.data;
  },

  createCategory: async (data: { name: string; icon?: string; color?: string }): Promise<{ category: Category }> => {
    const response = await api.post('/categories', data);
    return response.data;
  },

  updateCategory: async (categoryId: number, data: { name?: string; icon?: string; color?: string }): Promise<{ category: Category }> => {
    const response = await api.put(`/categories/${categoryId}`, data);
    return response.data;
  },

  deleteCategory: async (categoryId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/categories/${categoryId}`);
    return response.data;
  },
};

// ============================================================================
// STATISTICS API
// ============================================================================

export interface GroupStatistics {
  summary: {
    totalExpenses: number;
    expenseCount: number;
    averageExpense: number;
    largestExpense: { description: string; amount: number; date: string } | null;
  };
  categoryStats: Array<{ name: string; count: number; total: number; percentage: number }>;
  monthlyTrend: Array<{ month: string; total: number; count: number }>;
  topSpenders: Array<{ userId: number; name: string; total: number; count: number }>;
  daysOfWeekStats: Array<{ day: string; total: number }>;
  recentExpenses: Array<{ id: number; description: string; amount: number; category: string; date: string; payer: string }>;
}

export interface UserStatistics {
  summary: {
    totalPaid: number;
    totalOwed: number;
    netPosition: number;
    expenseCount: number;
    groupCount: number;
  };
  categoryStats: Array<{ name: string; total: number; count: number; percentage: number }>;
  monthlySpending: Array<{ month: string; total: number }>;
  groupStats: Array<{ groupId: number; groupName: string; totalPaid: number; expenseCount: number }>;
}

export const statisticsAPI = {
  getGroupStatistics: async (groupId: number): Promise<GroupStatistics> => {
    const response = await api.get(`/groups/${groupId}/statistics`);
    return response.data;
  },

  getUserStatistics: async (): Promise<UserStatistics> => {
    const response = await api.get('/statistics/user');
    return response.data;
  },
};

// ============================================================================
// BUDGET API
// ============================================================================

export interface Budget {
  id: number;
  groupId: number;
  category: string | null;
  budgetAmount: number;
  period: 'weekly' | 'monthly' | 'yearly';
  startDate: string;
  endDate: string | null;
  alertThreshold: number;
  isActive: boolean;
  createdBy: number;
  spent?: number;
  remaining?: number;
  percentUsed?: number;
  isOverBudget?: boolean;
  isNearLimit?: boolean;
  creator?: { id: number; name: string };
}

export interface BudgetAlert {
  budgetId: number;
  groupId: number;
  groupName: string;
  category: string;
  budgetAmount: number;
  spent: number;
  percentUsed: number;
  isOverBudget: boolean;
  alertType: 'over' | 'warning';
}

export interface CreateBudgetData {
  category?: string;
  budgetAmount: number;
  period?: 'weekly' | 'monthly' | 'yearly';
  startDate?: string;
  endDate?: string;
  alertThreshold?: number;
}

export const budgetAPI = {
  createBudget: async (groupId: number, data: CreateBudgetData): Promise<{ message: string; budget: Budget }> => {
    const response = await api.post(`/groups/${groupId}/budgets`, data);
    return response.data;
  },

  getGroupBudgets: async (groupId: number): Promise<{ budgets: Budget[] }> => {
    const response = await api.get(`/groups/${groupId}/budgets`);
    return response.data;
  },

  updateBudget: async (budgetId: number, data: Partial<CreateBudgetData & { isActive: boolean }>): Promise<{ message: string; budget: Budget }> => {
    const response = await api.put(`/budgets/${budgetId}`, data);
    return response.data;
  },

  deleteBudget: async (budgetId: number): Promise<{ message: string }> => {
    const response = await api.delete(`/budgets/${budgetId}`);
    return response.data;
  },

  getBudgetAlerts: async (): Promise<{ alerts: BudgetAlert[] }> => {
    const response = await api.get('/budgets/alerts');
    return response.data;
  },
};

// ============================================================================
// FRIEND EXPENSES API (Non-Group Expenses)
// ============================================================================

export interface Friend {
  id: number;
  name: string;
  phoneNumber: string;
  balance: number;
  expenseCount: number;
}

export interface FriendBalance {
  friendId: number;
  friendName: string;
  balance: number;
  expenseCount: number;
}

export interface CreateFriendExpenseData {
  description: string;
  amount: number;
  category?: string;
  friendId: number;
  splitType: 'equal' | 'custom';
  yourAmount?: number;
  friendAmount?: number;
  expenseDate?: string;
  receiptImageUrl?: string;
  currency?: string;
}

export const friendExpensesAPI = {
  create: async (data: CreateFriendExpenseData): Promise<{ message: string; expense: Expense }> => {
    const response = await api.post('/friend-expenses', data);
    return response.data;
  },

  getAll: async (friendId?: number): Promise<{ expenses: Expense[] }> => {
    const response = await api.get('/friend-expenses', {
      params: friendId ? { friendId } : {}
    });
    return response.data;
  },

  getFriends: async (): Promise<{ friends: Friend[] }> => {
    const response = await api.get('/friends');
    return response.data;
  },

  getFriendBalance: async (friendId: number): Promise<FriendBalance> => {
    const response = await api.get(`/friends/${friendId}/balance`);
    return response.data;
  },
};

export default api;

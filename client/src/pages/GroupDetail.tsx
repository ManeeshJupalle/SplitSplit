import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  groupsAPI,
  expensesAPI,
  aiAPI,
  commentsAPI,
  recurringExpensesAPI,
  attachmentsAPI,
  exportAPI,
  simplifyDebtsAPI,
  activityAPI,
  categoriesAPI,
  currencyAPI,
  statisticsAPI,
  Group,
  Expense,
  Balance,
  Comment,
  RecurringExpense,
  Attachment,
  SimplifiedTransaction,
  Activity,
  Category,
  Currency,
  GroupStatistics,
  GroupMember,
  budgetsAPI
} from '../utils/api';
import ReceiptGallery from '../components/ReceiptGallery';
import BudgetManager from '../components/BudgetManager';
import CustomDropdown from '../components/CustomDropdown';
import AIExpenseCapture from '../components/AIExpenseCapture';
import SmartSettlement from '../components/SmartSettlement';
import { AIParsedExpense } from '../utils/api';
import './GroupDetail.css';

// Authenticated Image Component
const AuthenticatedImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}> = ({ src, alt, className, onClick }) => {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchImage = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(src, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (response.ok) {
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          setImageSrc(objectUrl);
        }
      } catch (error) {
        console.error('Error loading image:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchImage();

    // Cleanup object URL on unmount
    return () => {
      if (imageSrc) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [src]);

  if (loading) {
    return <div className={className} style={{ background: 'rgba(134, 134, 139, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>⏳</div>;
  }

  return imageSrc ? (
    <img src={imageSrc} alt={alt} className={className} onClick={onClick} />
  ) : (
    <div className={className} style={{ background: 'rgba(244, 67, 54, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>❌</div>
  );
};

interface CustomSplit {
  userId: number;
  amount: string;
  included: boolean;
  shares: number;
}

interface ReceiptItem {
  id: string;
  name: string;
  price: number;
  taxCategory?: string;
  taxAmount?: number;
  assignedTo: number[]; // Array of user IDs
}

interface TaxBreakdown {
  [category: string]: {
    rate: number;
    amount: number;
  };
}

interface ParsedReceipt {
  items: ReceiptItem[];
  subtotal: number;
  tax: number;
  taxBreakdown?: TaxBreakdown;
  tip: number;
  total: number;
  category?: string;
  suggestedDescription?: string;
}

const GroupDetail: React.FC = () => {
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  const [group, setGroup] = useState<Group | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Add member modal
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [addMemberError, setAddMemberError] = useState('');

  // Add expense modal
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'other',
    splitType: 'equal' as 'equal' | 'custom' | 'percentage' | 'shares',
    currency: 'USD',
  });
  const [customSplits, setCustomSplits] = useState<CustomSplit[]>([]);
  const [addingExpense, setAddingExpense] = useState(false);
  const [addExpenseError, setAddExpenseError] = useState('');

  // Edit expense modal
  const [showEditExpense, setShowEditExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Settle up modal
  const [showSettleUp, setShowSettleUp] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleWithUser, setSettleWithUser] = useState<number | null>(null);
  const [settlingUp, setSettlingUp] = useState(false);

  // Group settings modal
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDescription, setEditGroupDescription] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  // Expense filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterDateRange, setFilterDateRange] = useState('all');

  // Receipt scanning
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [scannedReceiptFile, setScannedReceiptFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Item-based receipt splitting
  const [showItemSplit, setShowItemSplit] = useState(false);
  const [parsedReceipt, setParsedReceipt] = useState<ParsedReceipt | null>(null);
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([]);
  const [itemSuggestions, setItemSuggestions] = useState<Record<number, Array<{ userId: number; name: string; confidence: number; aiReason?: string }>>>({});
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Expense detail modal (for comments and attachments)
  const [showExpenseDetail, setShowExpenseDetail] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [addingComment, setAddingComment] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [enlargedImage, setEnlargedImage] = useState<string | null>(null);

  // Recurring expenses
  const [showRecurringExpenses, setShowRecurringExpenses] = useState(false);
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>([]);
  const [loadingRecurring, setLoadingRecurring] = useState(false);
  const [showAddRecurring, setShowAddRecurring] = useState(false);
  const [recurringForm, setRecurringForm] = useState({
    description: '',
    amount: '',
    category: 'other',
    frequency: 'monthly' as 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly',
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
  });
  const [addingRecurring, setAddingRecurring] = useState(false);

  // Simplify Debts modal
  const [showSimplifyDebts, setShowSimplifyDebts] = useState(false);
  const [simplifiedTransactions, setSimplifiedTransactions] = useState<SimplifiedTransaction[]>([]);
  const [loadingSimplify, setLoadingSimplify] = useState(false);

  // Activity feed
  const [showActivity, setShowActivity] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Export options
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Custom categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('📁');
  const [newCategoryColor, setNewCategoryColor] = useState('#6c757d');

  // Currency support
  const [currencies, setCurrencies] = useState<Currency[]>([]);

  // Statistics
  const [showStatistics, setShowStatistics] = useState(false);
  const [statistics, setStatistics] = useState<GroupStatistics | null>(null);
  const [loadingStatistics, setLoadingStatistics] = useState(false);

  // Receipt Gallery
  const [showGallery, setShowGallery] = useState(false);

  // Budget Manager
  const [showBudgets, setShowBudgets] = useState(false);

  // Members List Modal
  const [showMembersModal, setShowMembersModal] = useState(false);

  // AI Expense Capture
  const [showAICapture, setShowAICapture] = useState(false);

  // Smart Settlement
  const [showSmartSettlement, setShowSmartSettlement] = useState(false);

  // Budget Impact Warning
  const [budgetImpacts, setBudgetImpacts] = useState<Array<{
    category: string;
    message: string;
    willExceed: boolean;
  }>>([]);
  const [checkingBudget, setCheckingBudget] = useState(false);

  useEffect(() => {
    if (groupId) {
      fetchGroupData();
      fetchCurrencies();
    }
  }, [groupId]);

  const fetchCurrencies = async () => {
    try {
      const result = await currencyAPI.getCurrencies();
      setCurrencies(result.currencies);
    } catch (err) {
      console.error('Error loading currencies:', err);
    }
  };

  useEffect(() => {
    // Initialize custom splits when group members change or expense form opens
    if (group?.members && showAddExpense) {
      setCustomSplits(
        group.members.map((m) => ({
          userId: m.id,
          amount: '',
          included: true,
          shares: 1,
        }))
      );
    }
  }, [group?.members, showAddExpense]);

  const fetchGroupData = async () => {
    try {
      setLoading(true);
      setError('');

      const [groupResponse, expensesResponse, balancesResponse] = await Promise.all([
        groupsAPI.getById(Number(groupId)),
        expensesAPI.getGroupExpenses(Number(groupId)),
        expensesAPI.getGroupBalances(Number(groupId)),
      ]);

      const normalizedGroup = {
        ...groupResponse.group,
        members: Array.isArray(groupResponse.group?.members) ? groupResponse.group.members : [],
      };
      const normalizedExpenses = Array.isArray(expensesResponse?.expenses) ? expensesResponse.expenses : [];
      const normalizedBalances = Array.isArray(balancesResponse?.balances) ? balancesResponse.balances : [];

      setGroup(normalizedGroup);
      setExpenses(normalizedExpenses);
      setBalances(normalizedBalances);

      // Initialize group settings form
      setEditGroupName(normalizedGroup.name || '');
      setEditGroupDescription(normalizedGroup.description || '');
    } catch (err: any) {
      console.error('Error fetching group data:', err);
      setError(err.response?.data?.error || err.message || 'Failed to load group data');
    } finally {
      setLoading(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberPhone.trim()) return;

    setAddingMember(true);
    setAddMemberError('');

    try {
      await groupsAPI.addMember(Number(groupId), newMemberPhone);
      setNewMemberPhone('');
      setShowAddMember(false);
      await fetchGroupData();
    } catch (err: any) {
      setAddMemberError(err.response?.data?.error || err.message || 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    if (!window.confirm('Are you sure you want to remove this member?')) return;

    try {
      await groupsAPI.removeMember(Number(groupId), memberId);
      success('Member removed');
      await fetchGroupData();
    } catch (err: any) {
      toastError(err.response?.data?.error || err.message || 'Failed to remove member');
    }
  };

  const calculateSplits = () => {
    const amount = parseFloat(expenseForm.amount) || 0;

    if (expenseForm.splitType === 'equal') {
      const includedMembers = customSplits.filter((s) => s.included);
      const splitAmount = includedMembers.length > 0 ? amount / includedMembers.length : 0;
      return customSplits.map((s) => ({
        userId: s.userId,
        amount: s.included ? splitAmount : 0,
        shares: 1,
      }));
    } else if (expenseForm.splitType === 'percentage') {
      return customSplits.map((s) => ({
        userId: s.userId,
        amount: (parseFloat(s.amount) || 0) * amount / 100,
        shares: 1,
      }));
    } else if (expenseForm.splitType === 'shares') {
      // Split by shares
      const totalShares = customSplits.reduce((sum, s) => sum + (s.included ? s.shares : 0), 0);
      const amountPerShare = totalShares > 0 ? amount / totalShares : 0;
      return customSplits.map((s) => ({
        userId: s.userId,
        amount: s.included ? amountPerShare * s.shares : 0,
        shares: s.shares,
      }));
    } else {
      return customSplits.map((s) => ({
        userId: s.userId,
        amount: parseFloat(s.amount) || 0,
        shares: 1,
      }));
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.description.trim() || !expenseForm.amount) return;

    setAddingExpense(true);
    setAddExpenseError('');

    try {
      const amount = parseFloat(expenseForm.amount);
      if (isNaN(amount) || amount <= 0) {
        setAddExpenseError('Please enter a valid amount');
        setAddingExpense(false);
        return;
      }

      const calculatedSplits = calculateSplits();
      const splits = calculatedSplits.map((s) => ({
        userId: s.userId,
        amount: s.amount,
        shares: s.shares,
      }));

      // Validate splits sum
      const splitsTotal = splits.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(splitsTotal - amount) > 0.01) {
        setAddExpenseError(`Splits total (${splitsTotal.toFixed(2)}) must equal expense amount (${amount.toFixed(2)})`);
        setAddingExpense(false);
        return;
      }

      const expenseResult = await expensesAPI.create(Number(groupId), {
        description: expenseForm.description,
        amount,
        category: expenseForm.category,
        currency: expenseForm.currency,
        splits,
      });

      // If we have a scanned receipt file, upload it as an attachment
      if (scannedReceiptFile && expenseResult.expense?.id) {
        try {
          await attachmentsAPI.uploadAttachment(expenseResult.expense.id, scannedReceiptFile);
        } catch (attachErr) {
          console.error('Failed to upload receipt attachment:', attachErr);
          // Don't fail the expense creation, just log the error
        }
      }

      // Clear the stored receipt file
      setScannedReceiptFile(null);

      setExpenseForm({
        description: '',
        amount: '',
        category: 'other',
        splitType: 'equal',
        currency: 'USD',
      });
      setShowAddExpense(false);
      success('Expense added successfully');
      await fetchGroupData();
    } catch (err: any) {
      setAddExpenseError(err.response?.data?.error || err.message || 'Failed to add expense');
    } finally {
      setAddingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: number): Promise<boolean> => {
    if (!window.confirm('Are you sure you want to delete this expense?')) return false;

    try {
      await expensesAPI.delete(expenseId);
      await fetchGroupData();
      return true;
    } catch (err: any) {
      alert(err.response?.data?.error || err.message || 'Failed to delete expense');
      return false;
    }
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseForm({
      description: expense.description,
      amount: expense.amount.toString(),
      category: expense.category || 'other',
      splitType: 'equal',
      currency: 'USD',
    });
    setShowEditExpense(true);
  };

  const handleUpdateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;

    setAddingExpense(true);
    setAddExpenseError('');

    try {
      const amount = parseFloat(expenseForm.amount);
      await expensesAPI.update(editingExpense.id, {
        description: expenseForm.description,
        amount,
        category: expenseForm.category,
      });

      setShowEditExpense(false);
      setEditingExpense(null);
      await fetchGroupData();
    } catch (err: any) {
      setAddExpenseError(err.response?.data?.error || err.message || 'Failed to update expense');
    } finally {
      setAddingExpense(false);
    }
  };

  const handleSettleUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleWithUser || !settleAmount) return;

    setSettlingUp(true);

    try {
      // Create a settlement expense (negative expense that cancels out debt)
      const amount = parseFloat(settleAmount);
      await expensesAPI.create(Number(groupId), {
        description: `Settlement payment`,
        amount,
        category: 'settlement',
        paidBy: user?.id,
        splits: [{ userId: settleWithUser, amount }],
      });

      setShowSettleUp(false);
      setSettleAmount('');
      setSettleWithUser(null);
      success('Payment recorded successfully');
      await fetchGroupData();
    } catch (err: any) {
      toastError(err.response?.data?.error || err.message || 'Failed to record settlement');
    } finally {
      setSettlingUp(false);
    }
  };

  const handleUpdateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGroup(true);

    try {
      await groupsAPI.update(Number(groupId), {
        name: editGroupName,
        description: editGroupDescription,
      });
      setShowGroupSettings(false);
      await fetchGroupData();
    } catch (err: any) {
      alert(err.response?.data?.error || err.message || 'Failed to update group');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm('Are you sure you want to delete this group? This cannot be undone.')) return;

    try {
      await groupsAPI.delete(Number(groupId));
      navigate('/groups');
    } catch (err: any) {
      alert(err.response?.data?.error || err.message || 'Failed to delete group');
    }
  };

  // Handle AI-parsed expense - prefill form
  const handleAIParsedExpense = (expense: AIParsedExpense, _members: Array<{ id: number; name: string }>) => {
    setShowAICapture(false);

    // Prefill the expense form with parsed data
    setExpenseForm({
      description: expense.description,
      amount: expense.amount.toString(),
      category: expense.category || 'other',
      splitType: expense.splitType === 'exclude' ? 'equal' : expense.splitType,
      currency: 'USD',
    });

    // Initialize custom splits based on parsed data
    if (group?.members) {
      const newSplits = group.members.map((m) => {
        const isExcluded = expense.splitDetails?.excludeMemberIds?.includes(m.id) ||
          expense.splitDetails?.excludeMembers?.some(name =>
            m.name.toLowerCase().includes(name.toLowerCase())
          );
        return {
          userId: m.id,
          amount: '',
          included: !isExcluded,
          shares: 1,
        };
      });
      setCustomSplits(newSplits);
    }

    setShowAddExpense(true);
  };

  // Handle receipt file selection
  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanningReceipt(true);
    setAddExpenseError('');

    // Store the file for later upload as attachment
    setScannedReceiptFile(file);

    try {
      const formData = new FormData();
      formData.append('image', file);

      const result = await aiAPI.parseReceipt(formData);

      const categoryMap: Record<string, string> = {
        'Groceries': 'groceries',
        'Food & Dining': 'food',
        'Entertainment': 'entertainment',
        'Transportation': 'transport',
        'Shopping': 'shopping',
        'Healthcare': 'other',
        'Other': 'other',
      };

      // Check if we have items for item-based splitting
      if (result.items && result.items.length > 0) {
        // Convert items to our format with unique IDs
        const itemsWithIds: ReceiptItem[] = result.items.map((item: any, index: number) => ({
          id: `item-${index}`,
          name: item.name,
          price: typeof item.price === 'number' ? item.price : parseFloat(item.price) || 0,
          assignedTo: [], // No one assigned initially
        }));

        const receipt: ParsedReceipt = {
          items: itemsWithIds,
          subtotal: result.subtotal || 0,
          tax: result.tax || 0,
          tip: result.tip || 0,
          total: result.total || 0,
          category: categoryMap[result.category] || 'other',
          suggestedDescription: result.suggestedDescription || 'Receipt expense',
        };

        setParsedReceipt(receipt);
        setReceiptItems(itemsWithIds);
        setShowItemSplit(true);

        // Fetch AI suggestions for items
        fetchItemSuggestions(itemsWithIds);
      } else {
        // Fallback to regular expense form if no items detected
        setExpenseForm({
          description: result.suggestedDescription || result.storeName || 'Receipt expense',
          amount: result.total?.toString() || '',
          category: categoryMap[result.category] || 'other',
          splitType: 'equal',
          currency: 'USD',
        });
        setShowAddExpense(true);
      }
    } catch (err: any) {
      setAddExpenseError(err.response?.data?.error || err.message || 'Failed to scan receipt');
      setShowAddExpense(true);
    } finally {
      setScanningReceipt(false);
      // Clear file input to allow re-scanning
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Fetch AI suggestions for receipt items
  const fetchItemSuggestions = async (items: ReceiptItem[]) => {
    if (!groupId) return;

    setLoadingSuggestions(true);
    try {
      const result = await aiAPI.getItemSuggestions(
        items.map(item => ({ name: item.name, price: item.price })),
        Number(groupId)
      );

      // Convert to a map by item index
      const suggestionsMap: Record<number, Array<{ userId: number; name: string; confidence: number; aiReason?: string }>> = {};
      result.suggestions.forEach((s, idx) => {
        suggestionsMap[idx] = s.suggestions;
      });
      setItemSuggestions(suggestionsMap);
    } catch (err) {
      console.error('Failed to fetch item suggestions:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Apply all suggestions with high confidence
  const applyAllSuggestions = () => {
    setReceiptItems(prev =>
      prev.map((item, idx) => {
        const suggestions = itemSuggestions[idx] || [];
        const highConfidence = suggestions.filter(s => s.confidence >= 0.7);
        if (highConfidence.length > 0) {
          const newAssigned = [...new Set([...item.assignedTo, ...highConfidence.map(s => s.userId)])];
          return { ...item, assignedTo: newAssigned };
        }
        return item;
      })
    );
  };

  // Check budget impact when amount changes
  const checkBudgetImpact = async (amount: number, category: string) => {
    if (!groupId || amount <= 0) {
      setBudgetImpacts([]);
      return;
    }

    setCheckingBudget(true);
    try {
      const result = await budgetsAPI.checkImpact(Number(groupId), amount, category);
      if (result.hasImpact) {
        setBudgetImpacts(result.impacts.map(i => ({
          category: i.category,
          message: i.message,
          willExceed: i.willExceed
        })));
      } else {
        setBudgetImpacts([]);
      }
    } catch (err) {
      console.error('Budget impact check failed:', err);
      setBudgetImpacts([]);
    } finally {
      setCheckingBudget(false);
    }
  };

  // Debounced budget check on amount/category change
  useEffect(() => {
    const amount = parseFloat(expenseForm.amount) || 0;
    if (showAddExpense && amount > 0) {
      const timer = setTimeout(() => {
        checkBudgetImpact(amount, expenseForm.category);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      setBudgetImpacts([]);
    }
  }, [expenseForm.amount, expenseForm.category, showAddExpense, groupId]);

  // ============== COMMENTS & ATTACHMENTS HANDLERS ==============

  const openExpenseDetail = async (expense: Expense) => {
    setSelectedExpense(expense);
    setShowExpenseDetail(true);
    setLoadingComments(true);

    try {
      const [commentsRes, attachmentsRes] = await Promise.all([
        commentsAPI.getComments(expense.id),
        attachmentsAPI.getAttachments(expense.id),
      ]);
      setComments(commentsRes.comments);
      setAttachments(attachmentsRes.attachments);
    } catch (err) {
      console.error('Error loading expense details:', err);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !selectedExpense) return;

    setAddingComment(true);
    try {
      const res = await commentsAPI.addComment(selectedExpense.id, newComment);
      setComments([...comments, res.comment]);
      setNewComment('');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to add comment');
    } finally {
      setAddingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm('Delete this comment?')) return;

    try {
      await commentsAPI.deleteComment(commentId);
      setComments(comments.filter((c) => c.id !== commentId));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete comment');
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedExpense) return;

    setUploadingAttachment(true);
    try {
      const res = await attachmentsAPI.uploadAttachment(selectedExpense.id, file);
      setAttachments([...attachments, res.attachment]);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to upload attachment');
    } finally {
      setUploadingAttachment(false);
      if (attachmentInputRef.current) {
        attachmentInputRef.current.value = '';
      }
    }
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!window.confirm('Delete this attachment?')) return;

    try {
      await attachmentsAPI.deleteAttachment(attachmentId);
      setAttachments(attachments.filter((a) => a.id !== attachmentId));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete attachment');
    }
  };

  // ============== RECURRING EXPENSES HANDLERS ==============

  const fetchRecurringExpenses = async () => {
    setLoadingRecurring(true);
    try {
      const res = await recurringExpensesAPI.getGroupRecurringExpenses(Number(groupId));
      setRecurringExpenses(res.recurringExpenses);
    } catch (err) {
      console.error('Error loading recurring expenses:', err);
    } finally {
      setLoadingRecurring(false);
    }
  };

  const handleOpenRecurringExpenses = () => {
    setShowRecurringExpenses(true);
    fetchRecurringExpenses();
  };

  const handleAddRecurringExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recurringForm.description.trim() || !recurringForm.amount) return;

    setAddingRecurring(true);
    try {
      const amount = parseFloat(recurringForm.amount);
      await recurringExpensesAPI.create(Number(groupId), {
        description: recurringForm.description,
        amount,
        category: recurringForm.category,
        frequency: recurringForm.frequency,
        startDate: recurringForm.startDate,
        endDate: recurringForm.endDate || undefined,
      });

      setRecurringForm({
        description: '',
        amount: '',
        category: 'other',
        frequency: 'monthly',
        startDate: new Date().toISOString().split('T')[0],
        endDate: '',
      });
      setShowAddRecurring(false);
      fetchRecurringExpenses();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to create recurring expense');
    } finally {
      setAddingRecurring(false);
    }
  };

  const handleToggleRecurring = async (recurring: RecurringExpense) => {
    try {
      await recurringExpensesAPI.update(recurring.id, { isActive: !recurring.isActive });
      fetchRecurringExpenses();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update recurring expense');
    }
  };

  const handleDeleteRecurring = async (id: number) => {
    if (!window.confirm('Delete this recurring expense?')) return;

    try {
      await recurringExpensesAPI.delete(id);
      fetchRecurringExpenses();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete recurring expense');
    }
  };

  // ============== SIMPLIFY DEBTS HANDLERS ==============

  const handleOpenSimplifyDebts = async () => {
    setShowSimplifyDebts(true);
    setLoadingSimplify(true);
    try {
      const result = await simplifyDebtsAPI.getSimplifiedDebts(Number(groupId));
      setSimplifiedTransactions(result.simplifiedTransactions);
    } catch (err) {
      console.error('Error loading simplified debts:', err);
    } finally {
      setLoadingSimplify(false);
    }
  };

  // ============== ACTIVITY HANDLERS ==============

  const handleOpenActivity = async () => {
    setShowActivity(true);
    setLoadingActivity(true);
    try {
      const result = await activityAPI.getGroupActivity(Number(groupId));
      setActivities(result.activities);
    } catch (err) {
      console.error('Error loading activity:', err);
    } finally {
      setLoadingActivity(false);
    }
  };

  // ============== EXPORT HANDLERS ==============

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const blob = await exportAPI.exportToCSV(Number(groupId));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${group?.name || 'expenses'}-export.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setShowExportOptions(false);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to export');
    } finally {
      setExporting(false);
    }
  };

  const handleExportJSON = async () => {
    setExporting(true);
    try {
      const data = await exportAPI.exportToJSON(Number(groupId));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${group?.name || 'expenses'}-export.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setShowExportOptions(false);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to export');
    } finally {
      setExporting(false);
    }
  };

  // ============== CATEGORY HANDLERS ==============

  const fetchCategories = async () => {
    try {
      const result = await categoriesAPI.getCategories();
      setCategories(result.categories);
    } catch (err) {
      console.error('Error loading categories:', err);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    try {
      await categoriesAPI.createCategory({
        name: newCategoryName,
        icon: newCategoryIcon,
        color: newCategoryColor,
      });
      setNewCategoryName('');
      setNewCategoryIcon('📁');
      setNewCategoryColor('#6c757d');
      fetchCategories();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to create category');
    }
  };

  const handleDeleteCategory = async (categoryId: number) => {
    if (!window.confirm('Delete this category?')) return;

    try {
      await categoriesAPI.deleteCategory(categoryId);
      fetchCategories();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete category');
    }
  };

  // ============== STATISTICS HANDLERS ==============

  const handleOpenStatistics = async () => {
    setShowStatistics(true);
    setLoadingStatistics(true);
    try {
      const result = await statisticsAPI.getGroupStatistics(Number(groupId));
      setStatistics(result);
    } catch (err) {
      console.error('Error loading statistics:', err);
    } finally {
      setLoadingStatistics(false);
    }
  };

  // ============== PDF EXPORT ==============

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      const data = await exportAPI.exportToJSON(Number(groupId));

      // Create PDF content using browser print
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>${data.group.name} - Expense Report</title>
            <style>
              body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
              h1 { color: #6366f1; border-bottom: 2px solid #6366f1; padding-bottom: 10px; }
              h2 { color: #374151; margin-top: 30px; }
              .summary { background: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0; }
              .summary-item { display: flex; justify-content: space-between; margin: 8px 0; }
              table { width: 100%; border-collapse: collapse; margin-top: 15px; }
              th, td { padding: 10px; text-align: left; border-bottom: 1px solid #e5e7eb; }
              th { background: #f9fafb; font-weight: 600; }
              .amount { text-align: right; font-weight: 500; }
              .footer { margin-top: 40px; text-align: center; color: #9ca3af; font-size: 12px; }
              @media print { body { padding: 0; } }
            </style>
          </head>
          <body>
            <h1>${data.group.name} - Expense Report</h1>
            <p>Generated on ${new Date().toLocaleDateString()}</p>

            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-item">
                <span>Total Expenses:</span>
                <span><strong>$${data.summary.totalExpenses.toFixed(2)}</strong></span>
              </div>
              <div class="summary-item">
                <span>Number of Expenses:</span>
                <span>${data.summary.expenseCount}</span>
              </div>
              <div class="summary-item">
                <span>Members:</span>
                <span>${data.group.memberCount}</span>
              </div>
            </div>

            <h2>Expenses by Category</h2>
            <table>
              <tr><th>Category</th><th class="amount">Amount</th></tr>
              ${Object.entries(data.summary.expensesByCategory).map(([cat, amount]) =>
                `<tr><td>${cat}</td><td class="amount">$${(amount as number).toFixed(2)}</td></tr>`
              ).join('')}
            </table>

            <h2>All Expenses</h2>
            <table>
              <tr><th>Date</th><th>Description</th><th>Paid By</th><th class="amount">Amount</th></tr>
              ${data.expenses.map((exp: any) =>
                `<tr>
                  <td>${new Date(exp.date).toLocaleDateString()}</td>
                  <td>${exp.description}</td>
                  <td>${exp.paidBy}</td>
                  <td class="amount">$${exp.amount.toFixed(2)}</td>
                </tr>`
              ).join('')}
            </table>

            <div class="footer">
              <p>Generated by SplitVerse</p>
            </div>
          </body>
          </html>
        `);
        printWindow.document.close();
        printWindow.print();
      }
      setShowExportOptions(false);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to generate PDF');
    } finally {
      setExporting(false);
    }
  };

  // ============== ITEM-BASED SPLIT HANDLERS ==============

  const toggleItemAssignment = (itemId: string, userId: number) => {
    setReceiptItems(items =>
      items.map(item => {
        if (item.id === itemId) {
          const isAssigned = item.assignedTo.includes(userId);
          return {
            ...item,
            assignedTo: isAssigned
              ? item.assignedTo.filter(id => id !== userId)
              : [...item.assignedTo, userId]
          };
        }
        return item;
      })
    );
  };

  const assignAllItemsTo = (userId: number) => {
    setReceiptItems(items =>
      items.map(item => ({
        ...item,
        assignedTo: item.assignedTo.includes(userId)
          ? item.assignedTo
          : [...item.assignedTo, userId]
      }))
    );
  };

  const calculateItemBasedSplits = (): { userId: number; amount: number }[] => {
    const userTotals: Record<number, number> = {};
    const members = group?.members || [];

    // Initialize totals for all members
    members.forEach(m => { userTotals[m.id] = 0; });

    // Calculate each user's share based on assigned items (including per-item tax)
    receiptItems.forEach(item => {
      if (item.assignedTo.length > 0) {
        // Use item price + tax if available, otherwise just item price
        const itemTotal = item.price + (item.taxAmount || 0);
        const splitAmount = itemTotal / item.assignedTo.length;
        item.assignedTo.forEach(userId => {
          userTotals[userId] = (userTotals[userId] || 0) + splitAmount;
        });
      }
    });

    // Add proportional tip to users who have items (if tip exists)
    const tip = parsedReceipt?.tip || 0;
    if (tip > 0) {
      const itemsTotal = receiptItems.reduce((sum, item) => sum + item.price, 0);
      if (itemsTotal > 0) {
        Object.keys(userTotals).forEach(userIdStr => {
          const userId = parseInt(userIdStr);
          if (userTotals[userId] > 0) {
            // Calculate user's proportion based on items (not including tax)
            const userItemsTotal = receiptItems
              .filter(item => item.assignedTo.includes(userId))
              .reduce((sum, item) => sum + (item.price / item.assignedTo.length), 0);
            const proportion = userItemsTotal / itemsTotal;
            userTotals[userId] += tip * proportion;
          }
        });
      }
    }

    return Object.entries(userTotals)
      .filter(([_, amount]) => amount > 0)
      .map(([userId, amount]) => ({
        userId: parseInt(userId),
        amount: Math.round(amount * 100) / 100
      }));
  };

  const handleCreateItemSplitExpense = async () => {
    if (!parsedReceipt || receiptItems.every(item => item.assignedTo.length === 0)) {
      setAddExpenseError('Please assign at least one item to a group member');
      return;
    }

    setAddingExpense(true);
    setAddExpenseError('');

    try {
      const splits = calculateItemBasedSplits();
      const totalAmount = splits.reduce((sum, s) => sum + s.amount, 0);

      if (totalAmount <= 0) {
        setAddExpenseError('No items have been assigned to any members');
        setAddingExpense(false);
        return;
      }

      const expenseResult = await expensesAPI.create(Number(groupId), {
        description: parsedReceipt.suggestedDescription || 'Receipt expense',
        amount: totalAmount,
        category: parsedReceipt.category,
        currency: 'USD',
        splits: splits.map(s => ({ userId: s.userId, amount: s.amount, shares: 1 })),
      });

      // Upload receipt as attachment if we have the file
      if (scannedReceiptFile && expenseResult.expense?.id) {
        try {
          await attachmentsAPI.uploadAttachment(expenseResult.expense.id, scannedReceiptFile);
        } catch (attachErr) {
          console.error('Failed to upload receipt attachment:', attachErr);
        }
      }

      // Reset state
      setScannedReceiptFile(null);
      setParsedReceipt(null);
      setReceiptItems([]);
      setShowItemSplit(false);
      await fetchGroupData();
    } catch (err: any) {
      setAddExpenseError(err.response?.data?.error || err.message || 'Failed to create expense');
    } finally {
      setAddingExpense(false);
    }
  };

  // Filter expenses
  const filteredExpenses = expenses.filter((expense) => {
    const description = typeof expense.description === 'string' ? expense.description : '';
    const category = typeof expense.category === 'string' ? expense.category : 'other';
    const matchesSearch = description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === 'all' || category === filterCategory;

    let matchesDate = true;
    if (filterDateRange !== 'all') {
      const expDate = new Date(expense.expenseDate || expense.date || Date.now());
      const now = new Date();
      if (filterDateRange === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        matchesDate = expDate >= weekAgo;
      } else if (filterDateRange === 'month') {
        const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        matchesDate = expDate >= monthAgo;
      } else if (filterDateRange === 'year') {
        const yearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        matchesDate = expDate >= yearAgo;
      }
    }

    return matchesSearch && matchesCategory && matchesDate;
  });

  const formatCurrency = (amount: number | string | null | undefined) => {
    const safeAmount = Number(amount);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number.isFinite(safeAmount) ? safeAmount : 0);
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getInitials = (name: string) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getUserBalance = () => {
    const userBalance = balances.find((b) => b.userId === user?.id);
    return userBalance?.balance || 0;
  };

  // ============== SPLITWISE-LIKE LAYOUT HELPERS ==============

  // Group expenses by month
  const groupExpensesByMonth = (expenses: Expense[]) => {
    const grouped: Record<string, Expense[]> = {};

    expenses.forEach((expense) => {
      const date = new Date(expense.expenseDate || expense.date || Date.now());
      const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
      const monthYear = safeDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

      if (!grouped[monthYear]) {
        grouped[monthYear] = [];
      }
      grouped[monthYear].push(expense);
    });

    return grouped;
  };

  // Get balance with specific member
  const getSplitAmountForUser = (expense: Expense, userId: number): number => {
    const split = expense.splits?.find((s) => s.userId === userId);
    if (split) {
      return Number(split.amount) || 0;
    }

    const splitWith = Array.isArray(expense.splitWith) ? expense.splitWith : [];
    const splitWithUser = splitWith.find((member) => member.id === userId);
    return Number(splitWithUser?.ExpenseSplit?.amountOwed) || 0;
  };

  const getBalanceWithMember = (memberId: number): number => {
    if (!user) return 0;

    let balance = 0;
    expenses.forEach((expense) => {
      // If current user paid
      if (expense.paidBy === user.id) {
        balance += getSplitAmountForUser(expense, memberId);
      }
      // If the other member paid
      if (expense.paidBy === memberId) {
        balance -= getSplitAmountForUser(expense, user.id);
      }
    });

    return balance;
  };

  // Get category emoji
  const getCategoryEmoji = (category: string): string => {
    const normalizedCategory = String(category || '').toLowerCase();
    const emojiMap: Record<string, string> = {
      food: '🍽️',
      groceries: '🛒',
      transport: '🚗',
      entertainment: '🎬',
      shopping: '🛍️',
      utilities: '💡',
      rent: '🏠',
      healthcare: '⚕️',
      settlement: '💸',
      other: '📝',
    };
    return emojiMap[normalizedCategory] || '??';
  };

  // Get individual member balances for display
  const getMemberBalances = () => {
    if (!group?.members || !user) return [];

    return group.members
      .filter((m) => m.id !== user.id)
      .map((member) => {
        const balance = getBalanceWithMember(member.id);
        return { member, balance };
      })
      .filter((item) => item.balance !== 0)
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  };

  if (loading) {
    return (
      <div className="group-detail-container">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading group...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="group-detail-container">
        <div className="error-state">
          <p>{error}</p>
          <button onClick={() => navigate('/groups')}>Back to Groups</button>
        </div>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="group-detail-container">
        <div className="error-state">
          <p>Group not found</p>
          <button onClick={() => navigate('/groups')}>Back to Groups</button>
        </div>
      </div>
    );
  }

  const userBalance = getUserBalance();
  const memberBalances = getMemberBalances();
  const groupedExpenses = groupExpensesByMonth(filteredExpenses);

  return (
    <div className="group-detail-page">
      {/* iOS Glassmorphism Header */}
      <header className="group-detail-header">
        <div className="header-nav">
          <button className="btn-icon" onClick={() => navigate('/groups')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7"/>
            </svg>
          </button>
          <button className="btn-icon" onClick={() => setShowGroupSettings(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <div className="header-title-section">
          <h1 className="header-title">{group.name}</h1>
          {group.description && <p className="header-subtitle">{group.description}</p>}
          <button className="members-chip" onClick={() => setShowMembersModal(true)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87m-4-12a4 4 0 0 1 0 7.75"/>
            </svg>
            <span>{group.members?.length || 0} people</span>
          </button>
        </div>
      </header>

      {/* Hero Balance Card */}
      <div className="hero-balance-card">
        <div className="hero-label">
          {userBalance > 0
            ? 'You are owed'
            : userBalance < 0
            ? 'You owe'
            : 'You are all settled up!'}
        </div>
        {userBalance !== 0 && (
          <div className={`hero-amount ${userBalance > 0 ? 'positive' : 'negative'}`}>
            {formatCurrency(Math.abs(userBalance))} overall
          </div>
        )}

        {/* Individual member balances */}
        {memberBalances.length > 0 && (
          <div className="member-balances-breakdown">
            {memberBalances.map(({ member, balance }) => (
              <div key={member.id} className="member-balance-row">
                <div className="member-info">
                  <div className="member-avatar-small">{getInitials(member.name)}</div>
                  <span className="member-name">{member.name}</span>
                </div>
                <span className={`member-amount ${balance > 0 ? 'positive' : 'negative'}`}>
                  {balance > 0 ? 'owes you' : 'you owe'} {formatCurrency(Math.abs(balance))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons Row */}
      <div className="action-buttons-row">
        {userBalance !== 0 && (
          <button className="btn-settle-up" onClick={() => setShowSettleUp(true)}>
            Settle up
          </button>
        )}
        <button className="btn-smart-settle" onClick={() => setShowSmartSettlement(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
          </svg>
          Smart Settle
        </button>
        <button className="btn-glass" onClick={() => setShowAddMember(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87m-4-12a4 4 0 0 1 0 7.75"/>
          </svg>
          <span>Add Member</span>
        </button>
        <button className="btn-glass" onClick={handleOpenStatistics}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M3 3v18h18"/>
            <path d="M18 17V9M13 17V5M8 17v-3"/>
          </svg>
          <span>Charts</span>
        </button>
      </div>

      {/* Additional Action Buttons - Scrollable */}
      <div className="additional-actions">
        <button className="btn-secondary-action" onClick={() => setShowGallery(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <path d="m21 15-5-5L5 21"/>
          </svg>
          Receipts
        </button>
        <button className="btn-secondary-action" onClick={handleOpenSimplifyDebts}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
          </svg>
          Simplify
        </button>
        <button className="btn-secondary-action" onClick={handleOpenActivity}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>
          </svg>
          Activity
        </button>
        <button className="btn-secondary-action" onClick={() => setShowBudgets(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="1" y="4" width="22" height="16" rx="2"/>
            <path d="M1 10h22"/>
          </svg>
          Budgets
        </button>
        <button className="btn-secondary-action" onClick={handleOpenRecurringExpenses}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
            <path d="M21 3v5h-5"/>
          </svg>
          Recurring
        </button>
        <button className="btn-secondary-action" onClick={() => setShowExportOptions(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export
        </button>
      </div>

      {/* Filters Section */}
      {expenses.length > 0 && (
        <div className="filters-section">
          <div className="search-input-container">
            <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              type="text"
              placeholder="Search expenses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="filter-search-input"
            />
          </div>
          <CustomDropdown
            value={filterCategory}
            onChange={setFilterCategory}
            options={[
              { value: 'all', label: 'All Categories' },
              { value: 'food', label: 'Food & Drinks' },
              { value: 'groceries', label: 'Groceries' },
              { value: 'transport', label: 'Transport' },
              { value: 'entertainment', label: 'Entertainment' },
              { value: 'utilities', label: 'Utilities' },
              { value: 'rent', label: 'Rent' },
              { value: 'shopping', label: 'Shopping' },
              { value: 'other', label: 'Other' }
            ]}
          />
          <CustomDropdown
            value={filterDateRange}
            onChange={setFilterDateRange}
            options={[
              { value: 'all', label: 'All Time' },
              { value: 'week', label: 'Last Week' },
              { value: 'month', label: 'Last Month' },
              { value: 'year', label: 'Last Year' }
            ]}
          />
        </div>
      )}

      {/* Transactions Container */}
      <div className="transactions-container">
        {filteredExpenses.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3 className="empty-title">
              {expenses.length === 0 ? 'No expenses yet' : 'No matching expenses'}
            </h3>
            <p className="empty-text">
              {expenses.length === 0 ? 'Tap the + button below to add your first expense!' : 'Try adjusting your filters'}
            </p>
          </div>
        ) : (
          <>
            {Object.entries(groupedExpenses).map(([monthYear, monthExpenses]) => (
              <div key={monthYear} className="month-section">
                <div className="month-title">{monthYear}</div>
                <div className="transaction-list">
                  {monthExpenses.map((expense) => {
                    const date = new Date(expense.expenseDate || expense.date);
                    const dayOfMonth = date.getDate();
                    const monthShort = date.toLocaleDateString('en-US', { month: 'short' });
                    const payer = group.members?.find((m) => m.id === expense.paidBy);
                    const isYouPayer = expense.paidBy === user?.id;
                    const expenseAmount = Number(expense.amount) || 0;

                    // Calculate user's share
                    const userShare = user ? getSplitAmountForUser(expense, user.id) : 0;
                    const userOwes = !isYouPayer && userShare > 0;
                    const userLent = isYouPayer && expenseAmount > userShare;

                    return (
                      <div
                        key={expense.id}
                        className="transaction-card"
                        onClick={() => openExpenseDetail(expense)}
                      >
                        <div className="date-container">
                          <div className="date-day">{dayOfMonth}</div>
                          <div className="date-month">{monthShort}</div>
                        </div>
                        <div className="category-icon-container">
                          <div className="category-icon">
                            {getCategoryEmoji(expense.category)}
                          </div>
                        </div>
                        <div className="transaction-details">
                          <div className="transaction-description">{expense.description}</div>
                          <div className="transaction-subtitle">
                            {isYouPayer ? 'You' : payer?.name} paid {formatCurrency(expense.amount)}
                          </div>
                        </div>
                        <div className="transaction-amount">
                          {userOwes && (
                            <div className="amount-status">
                              <div className="status-label">you owe</div>
                              <div className="amount-value negative">{formatCurrency(userShare)}</div>
                            </div>
                          )}
                          {userLent && (
                            <div className="amount-status">
                              <div className="status-label">you lent</div>
                              <div className="amount-value positive">{formatCurrency(expenseAmount - userShare)}</div>
                            </div>
                          )}
                          {!userOwes && !userLent && (
                            <div className="amount-status">
                              <div className="status-label settled">not involved</div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Hidden file input for receipt scanning */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleReceiptUpload}
        accept="image/*"
        style={{ display: 'none' }}
      />

      {/* Floating Action Buttons */}
      <div className="fab-container">
        <button
          className="fab-secondary fab-ai"
          onClick={() => setShowAICapture(true)}
          title="AI Capture"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" y1="19" x2="12" y2="22"/>
          </svg>
        </button>
        <button
          className="fab-secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={scanningReceipt}
          title="Scan Receipt"
        >
          {scanningReceipt ? (
            <div className="fab-spinner">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" strokeDasharray="63" strokeDashoffset="50" strokeLinecap="round"/>
              </svg>
            </div>
          ) : (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
              <circle cx="12" cy="13" r="4"/>
            </svg>
          )}
        </button>
        <button
          className="fab-main"
          onClick={() => setShowAddExpense(true)}
          title="Add Expense"
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </button>
      </div>

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="modal-overlay" onClick={() => setShowAddMember(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Member</h2>
            <form onSubmit={handleAddMember}>
              {addMemberError && (
                <div className="error-message">{addMemberError}</div>
              )}
              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="tel"
                  value={newMemberPhone}
                  onChange={(e) => setNewMemberPhone(e.target.value)}
                  placeholder="+1234567890"
                  required
                  disabled={addingMember}
                />
                <small className="form-help">
                  Enter the phone number of an existing user
                </small>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddMember(false)}
                  disabled={addingMember}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={addingMember}
                >
                  {addingMember ? 'Adding...' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showAddExpense && (
        <div className="modal-overlay" onClick={() => { setShowAddExpense(false); setScannedReceiptFile(null); setBudgetImpacts([]); }}>
          <div className="modal expense-modal" onClick={(e) => e.stopPropagation()}>
            <div className="expense-modal-header">
              <div className="expense-modal-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="1" x2="12" y2="23"/>
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                </svg>
              </div>
              <div>
                <h2>Add Expense</h2>
                <p>Split costs with your group</p>
              </div>
              <button className="btn-close-modal" onClick={() => { setShowAddExpense(false); setScannedReceiptFile(null); setBudgetImpacts([]); }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="expense-form">
              {addExpenseError && (
                <div className="error-message">{addExpenseError}</div>
              )}

              {/* Description Field */}
              <div className="expense-field">
                <label>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                  Description
                </label>
                <input
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  placeholder="What was this expense for?"
                  required
                  disabled={addingExpense}
                  className="expense-input"
                />
              </div>

              {/* Amount & Category Row */}
              <div className="expense-row">
                <div className="expense-field expense-amount-field">
                  <label>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="12" y1="1" x2="12" y2="23"/>
                      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                    </svg>
                    Amount
                  </label>
                  <div className="expense-amount-input">
                    <span className="currency-symbol">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={expenseForm.amount}
                      onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                      placeholder="0.00"
                      required
                      disabled={addingExpense}
                    />
                    <select
                      value={expenseForm.currency}
                      onChange={(e) => setExpenseForm({ ...expenseForm, currency: e.target.value })}
                      disabled={addingExpense}
                      className="currency-dropdown"
                    >
                      {currencies.length > 0 ? currencies.map((c) => (
                        <option key={c.code} value={c.code}>{c.code}</option>
                      )) : (
                        <>
                          <option value="USD">USD</option>
                          <option value="EUR">EUR</option>
                          <option value="GBP">GBP</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div className="expense-field">
                  <label>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                    </svg>
                    Category
                  </label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    disabled={addingExpense}
                    className="expense-select"
                  >
                    <option value="food">🍽️ Food & Drinks</option>
                    <option value="groceries">🛒 Groceries</option>
                    <option value="transport">🚗 Transport</option>
                    <option value="entertainment">🎬 Entertainment</option>
                    <option value="utilities">💡 Utilities</option>
                    <option value="rent">🏠 Rent</option>
                    <option value="shopping">🛍️ Shopping</option>
                    <option value="other">📦 Other</option>
                  </select>
                </div>
              </div>

              {/* Budget Impact Warning */}
              {budgetImpacts.length > 0 && (
                <div className="budget-impact-warnings">
                  {budgetImpacts.map((impact, idx) => (
                    <div
                      key={idx}
                      className={`budget-impact-alert ${impact.willExceed ? 'exceed' : 'warning'}`}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                        <line x1="12" y1="9" x2="12" y2="13"/>
                        <line x1="12" y1="17" x2="12.01" y2="17"/>
                      </svg>
                      <span>{impact.message}</span>
                    </div>
                  ))}
                </div>
              )}
              {checkingBudget && (
                <div className="budget-checking">
                  <span className="spinner-small"></span>
                  Checking budget...
                </div>
              )}

              {/* Split Type Selection */}
              <div className="expense-field">
                <label>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                    <circle cx="8.5" cy="7" r="4"/>
                    <line x1="20" y1="8" x2="20" y2="14"/>
                    <line x1="23" y1="11" x2="17" y2="11"/>
                  </svg>
                  Split Type
                </label>
                <div className="split-type-selector">
                  <button
                    type="button"
                    className={`split-type-option ${expenseForm.splitType === 'equal' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'equal' })}
                  >
                    <span className="split-icon">⚖️</span>
                    <span>Equal</span>
                  </button>
                  <button
                    type="button"
                    className={`split-type-option ${expenseForm.splitType === 'shares' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'shares' })}
                  >
                    <span className="split-icon">📊</span>
                    <span>Shares</span>
                  </button>
                  <button
                    type="button"
                    className={`split-type-option ${expenseForm.splitType === 'custom' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'custom' })}
                  >
                    <span className="split-icon">✏️</span>
                    <span>Custom</span>
                  </button>
                  <button
                    type="button"
                    className={`split-type-option ${expenseForm.splitType === 'percentage' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'percentage' })}
                  >
                    <span className="split-icon">%</span>
                    <span>Percent</span>
                  </button>
                </div>
              </div>

              {/* Split Details */}
              <div className="expense-split-details">
                <div className="split-details-header">
                  <span>Split between</span>
                  <span className="split-total">
                    Total: {formatCurrency(parseFloat(expenseForm.amount) || 0)}
                  </span>
                </div>
                
                {expenseForm.splitType === 'equal' ? (
                  <div className="split-members-list">
                    {group.members?.map((member, idx) => {
                      const split = customSplits[idx];
                      const amount = parseFloat(expenseForm.amount) || 0;
                      const includedCount = customSplits.filter((s) => s.included).length;
                      const perPerson = includedCount > 0 ? amount / includedCount : 0;

                      return (
                        <div key={member.id} className={`split-member-row ${split?.included ? 'included' : 'excluded'}`}>
                          <label className="split-member-checkbox">
                            <input
                              type="checkbox"
                              checked={split?.included ?? true}
                              onChange={(e) => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], included: e.target.checked };
                                setCustomSplits(newSplits);
                              }}
                            />
                            <span className="checkmark"></span>
                          </label>
                          <div className="split-member-info">
                            <div className="split-member-avatar">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="split-member-name">
                              {member.name}
                              {member.id === user?.id && <span className="you-badge">You</span>}
                            </span>
                          </div>
                          <span className="split-member-amount">
                            {split?.included ? formatCurrency(perPerson) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : expenseForm.splitType === 'shares' ? (
                  <div className="split-members-list">
                    {group.members?.map((member, idx) => {
                      const split = customSplits[idx];
                      const amount = parseFloat(expenseForm.amount) || 0;
                      const totalShares = customSplits.reduce((sum, s) => sum + (s.included ? s.shares : 0), 0);
                      const perShare = totalShares > 0 ? amount / totalShares : 0;
                      const memberAmount = split?.included ? perShare * split.shares : 0;

                      return (
                        <div key={member.id} className={`split-member-row ${split?.included ? 'included' : 'excluded'}`}>
                          <label className="split-member-checkbox">
                            <input
                              type="checkbox"
                              checked={split?.included ?? true}
                              onChange={(e) => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], included: e.target.checked };
                                setCustomSplits(newSplits);
                              }}
                            />
                            <span className="checkmark"></span>
                          </label>
                          <div className="split-member-info">
                            <div className="split-member-avatar">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="split-member-name">
                              {member.name}
                              {member.id === user?.id && <span className="you-badge">You</span>}
                            </span>
                          </div>
                          <div className="shares-control">
                            <button
                              type="button"
                              className="shares-btn"
                              onClick={() => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], shares: Math.max(1, (split?.shares || 1) - 1) };
                                setCustomSplits(newSplits);
                              }}
                              disabled={!split?.included || split?.shares <= 1}
                            >
                              −
                            </button>
                            <span className="shares-value">{split?.shares || 1}</span>
                            <button
                              type="button"
                              className="shares-btn"
                              onClick={() => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], shares: (split?.shares || 1) + 1 };
                                setCustomSplits(newSplits);
                              }}
                              disabled={!split?.included}
                            >
                              +
                            </button>
                          </div>
                          <span className="split-member-amount">
                            {split?.included ? formatCurrency(memberAmount) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : expenseForm.splitType === 'custom' ? (
                  <div className="split-members-list">
                    {group.members?.map((member, idx) => {
                      const split = customSplits[idx];
                      return (
                        <div key={member.id} className="split-member-row included">
                          <div className="split-member-info">
                            <div className="split-member-avatar">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="split-member-name">
                              {member.name}
                              {member.id === user?.id && <span className="you-badge">You</span>}
                            </span>
                          </div>
                          <div className="custom-amount-input">
                            <span className="currency-prefix">$</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={split?.amount || ''}
                              onChange={(e) => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], amount: e.target.value, included: parseFloat(e.target.value) > 0 };
                                setCustomSplits(newSplits);
                              }}
                              placeholder="0.00"
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div className="custom-split-summary">
                      <span>Assigned:</span>
                      <span className={
                        Math.abs(customSplits.reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0) - (parseFloat(expenseForm.amount) || 0)) < 0.01
                          ? 'balanced' : 'unbalanced'
                      }>
                        {formatCurrency(customSplits.reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0))}
                        {' / '}
                        {formatCurrency(parseFloat(expenseForm.amount) || 0)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="split-members-list">
                    {group.members?.map((member, idx) => {
                      const split = customSplits[idx];
                      const amount = parseFloat(expenseForm.amount) || 0;
                      const percentage = parseFloat(split?.amount) || 0;
                      const memberAmount = (amount * percentage) / 100;
                      return (
                        <div key={member.id} className="split-member-row included">
                          <div className="split-member-info">
                            <div className="split-member-avatar">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="split-member-name">
                              {member.name}
                              {member.id === user?.id && <span className="you-badge">You</span>}
                            </span>
                          </div>
                          <div className="percentage-input">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              value={split?.amount || ''}
                              onChange={(e) => {
                                const newSplits = [...customSplits];
                                newSplits[idx] = { ...newSplits[idx], amount: e.target.value, included: parseFloat(e.target.value) > 0 };
                                setCustomSplits(newSplits);
                              }}
                              placeholder="0"
                            />
                            <span className="percent-suffix">%</span>
                          </div>
                          <span className="split-member-amount">
                            {formatCurrency(memberAmount)}
                          </span>
                        </div>
                      );
                    })}
                    <div className="custom-split-summary">
                      <span>Total:</span>
                      <span className={
                        Math.abs(customSplits.reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0) - 100) < 0.01
                          ? 'balanced' : 'unbalanced'
                      }>
                        {customSplits.reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="expense-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => { setShowAddExpense(false); setScannedReceiptFile(null); setBudgetImpacts([]); }}
                  disabled={addingExpense}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-add-expense"
                  disabled={addingExpense || !expenseForm.description.trim() || !expenseForm.amount}
                >
                  {addingExpense ? (
                    <>
                      <span className="spinner-small"></span>
                      Adding...
                    </>
                  ) : (
                    <>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                      Add Expense
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Expense Modal */}
      {showEditExpense && editingExpense && (
        <div className="modal-overlay" onClick={() => setShowEditExpense(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Edit Expense</h2>
            <form onSubmit={handleUpdateExpense}>
              {addExpenseError && (
                <div className="error-message">{addExpenseError}</div>
              )}
              <div className="form-group">
                <label>Description</label>
                <input
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, description: e.target.value })
                  }
                  required
                  disabled={addingExpense}
                />
              </div>
              <div className="form-group">
                <label>Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, amount: e.target.value })
                  }
                  required
                  disabled={addingExpense}
                />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select
                  value={expenseForm.category}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, category: e.target.value })
                  }
                  disabled={addingExpense}
                >
                  <option value="food">Food & Drinks</option>
                  <option value="groceries">Groceries</option>
                  <option value="transport">Transport</option>
                  <option value="entertainment">Entertainment</option>
                  <option value="utilities">Utilities</option>
                  <option value="rent">Rent</option>
                  <option value="shopping">Shopping</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowEditExpense(false)}
                  disabled={addingExpense}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={addingExpense}
                >
                  {addingExpense ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Up Modal */}
      {showSettleUp && (
        <div className="modal-overlay" onClick={() => setShowSettleUp(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Settle Up</h2>
            <form onSubmit={handleSettleUp}>
              <div className="form-group">
                <label>Settle with</label>
                <select
                  value={settleWithUser || ''}
                  onChange={(e) => setSettleWithUser(Number(e.target.value))}
                  required
                >
                  <option value="">Select member...</option>
                  {(group.members?.filter((m) => m.id !== user?.id) || []).map((member) => {
                    const balance = balances.find((b) => b.userId === member.id);
                    return (
                      <option key={member.id} value={member.id}>
                        {member.name} ({balance?.balance && balance.balance < 0 ? `owes you ${formatCurrency(Math.abs(balance.balance))}` : 'settled'})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="form-group">
                <label>Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowSettleUp(false)}
                  disabled={settlingUp}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={settlingUp}
                >
                  {settlingUp ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group Settings Modal */}
      {showGroupSettings && (
        <div className="modal-overlay" onClick={() => setShowGroupSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Group Settings</h2>
            <form onSubmit={handleUpdateGroup}>
              <div className="form-group">
                <label>Group Name</label>
                <input
                  type="text"
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  required
                  disabled={savingGroup}
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <input
                  type="text"
                  value={editGroupDescription}
                  onChange={(e) => setEditGroupDescription(e.target.value)}
                  placeholder="Optional description"
                  disabled={savingGroup}
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-danger"
                  onClick={handleDeleteGroup}
                  disabled={savingGroup}
                >
                  Delete Group
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowGroupSettings(false)}
                  disabled={savingGroup}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={savingGroup}
                >
                  {savingGroup ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expense Detail Modal (Comments & Attachments) */}
      {showExpenseDetail && selectedExpense && (
        <div className="modal-overlay" onClick={() => setShowExpenseDetail(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Expense Details</h2>
              <button className="btn-close" onClick={() => setShowExpenseDetail(false)}>×</button>
            </div>

            {/* Expense Info */}
            <div className="expense-detail-info">
              <div className="detail-row">
                <span className="detail-icon">{getCategoryIcon(selectedExpense.category)}</span>
                <div className="detail-content">
                  <h3>{selectedExpense.description}</h3>
                  <p className="detail-meta">
                    {formatCurrency(selectedExpense.amount)} • {formatDate(selectedExpense.expenseDate || selectedExpense.date)}
                  </p>
                </div>
              </div>
            </div>

            <div className="expense-detail-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowExpenseDetail(false);
                  handleEditExpense(selectedExpense);
                }}
              >
                Edit Expense
              </button>
              <button
                type="button"
                className="btn-secondary btn-danger"
                onClick={async () => {
                  const deleted = await handleDeleteExpense(selectedExpense.id);
                  if (deleted) {
                    setShowExpenseDetail(false);
                    setSelectedExpense(null);
                  }
                }}
              >
                Delete Expense
              </button>
            </div>

            {/* Attachments Section */}
            <div className="detail-section">
              <div className="section-header-small">
                <h4>Attachments ({attachments.length})</h4>
                <input
                  type="file"
                  ref={attachmentInputRef}
                  onChange={handleUploadAttachment}
                  accept="image/*,.pdf"
                  style={{ display: 'none' }}
                />
                <button
                  className="btn-small"
                  onClick={() => attachmentInputRef.current?.click()}
                  disabled={uploadingAttachment || attachments.length >= 5}
                >
                  {uploadingAttachment ? 'Uploading...' : '+ Add'}
                </button>
              </div>
              {loadingComments ? (
                <p className="loading-text">Loading...</p>
              ) : attachments.length === 0 ? (
                <p className="empty-text">No attachments yet</p>
              ) : (
                <div className="attachments-grid">
                  {attachments.map((attachment) => (
                    <div key={attachment.id} className="attachment-thumbnail-item">
                      {attachment.fileType.startsWith('image/') ? (
                        <div
                          className="attachment-thumbnail-container"
                          onClick={() => setEnlargedImage(attachmentsAPI.getAttachmentUrl(attachment.id))}
                        >
                          <AuthenticatedImage
                            src={attachmentsAPI.getAttachmentUrl(attachment.id)}
                            alt={attachment.fileName}
                            className="attachment-thumbnail"
                          />
                          <div className="thumbnail-overlay">
                            <span className="thumbnail-zoom-icon">🔍</span>
                          </div>
                        </div>
                      ) : (
                        <a
                          href={attachmentsAPI.getAttachmentUrl(attachment.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="attachment-file-link"
                        >
                          <div className="attachment-file-icon">📄</div>
                          <span className="attachment-file-name">{attachment.fileName}</span>
                        </a>
                      )}
                      <button
                        className="btn-attachment-delete"
                        onClick={() => handleDeleteAttachment(attachment.id)}
                        title="Delete attachment"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comments Section */}
            <div className="detail-section">
              <div className="section-header-small">
                <h4>Comments ({comments.length})</h4>
              </div>
              {loadingComments ? (
                <p className="loading-text">Loading comments...</p>
              ) : (
                <div className="comments-list">
                  {comments.length === 0 ? (
                    <p className="empty-text">No comments yet</p>
                  ) : (
                    comments.map((comment) => (
                      <div key={comment.id} className="comment-item">
                        <div className="comment-header">
                          <span className="comment-author">{comment.author?.name || 'Unknown'}</span>
                          <span className="comment-date">
                            {new Date(comment.createdAt).toLocaleDateString()}
                          </span>
                          {comment.userId === user?.id && (
                            <button
                              className="btn-remove-small"
                              onClick={() => handleDeleteComment(comment.id)}
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <p className="comment-content">{comment.content}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
              <form onSubmit={handleAddComment} className="comment-form">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment..."
                  disabled={addingComment}
                />
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={addingComment || !newComment.trim()}
                >
                  {addingComment ? '...' : 'Post'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Recurring Expenses Modal */}
      {showRecurringExpenses && (
        <div className="modal-overlay" onClick={() => setShowRecurringExpenses(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Recurring Expenses</h2>
              <button className="btn-close" onClick={() => setShowRecurringExpenses(false)}>×</button>
            </div>

            <div className="recurring-header">
              <p className="recurring-description">
                Recurring expenses are automatically created based on your schedule.
              </p>
              <button className="btn-add" onClick={() => setShowAddRecurring(true)}>
                + Add Recurring
              </button>
            </div>

            {loadingRecurring ? (
              <p className="loading-text">Loading...</p>
            ) : recurringExpenses.length === 0 ? (
              <div className="empty-state-small">
                <p>No recurring expenses set up yet.</p>
              </div>
            ) : (
              <div className="recurring-list">
                {recurringExpenses.map((recurring) => (
                  <div key={recurring.id} className={`recurring-item ${!recurring.isActive ? 'inactive' : ''}`}>
                    <div className="recurring-icon">{getCategoryIcon(recurring.category)}</div>
                    <div className="recurring-info">
                      <span className="recurring-name">{recurring.description}</span>
                      <span className="recurring-meta">
                        {formatCurrency(recurring.amount)} • {recurring.frequency}
                      </span>
                      <span className="recurring-next">
                        Next: {formatDate(recurring.nextDueDate)}
                      </span>
                    </div>
                    <div className="recurring-actions">
                      <button
                        className={`btn-toggle ${recurring.isActive ? 'active' : ''}`}
                        onClick={() => handleToggleRecurring(recurring)}
                        title={recurring.isActive ? 'Pause' : 'Resume'}
                      >
                        {recurring.isActive ? '⏸️' : '▶️'}
                      </button>
                      <button
                        className="btn-icon btn-delete"
                        onClick={() => handleDeleteRecurring(recurring.id)}
                        title="Delete"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Recurring Expense Modal */}
      {showAddRecurring && (
        <div className="modal-overlay" onClick={() => setShowAddRecurring(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Recurring Expense</h2>
            <form onSubmit={handleAddRecurringExpense}>
              <div className="form-group">
                <label>Description</label>
                <input
                  type="text"
                  value={recurringForm.description}
                  onChange={(e) => setRecurringForm({ ...recurringForm, description: e.target.value })}
                  placeholder="e.g., Monthly Rent"
                  required
                  disabled={addingRecurring}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={recurringForm.amount}
                    onChange={(e) => setRecurringForm({ ...recurringForm, amount: e.target.value })}
                    placeholder="0.00"
                    required
                    disabled={addingRecurring}
                  />
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <select
                    value={recurringForm.category}
                    onChange={(e) => setRecurringForm({ ...recurringForm, category: e.target.value })}
                    disabled={addingRecurring}
                  >
                    <option value="rent">Rent</option>
                    <option value="utilities">Utilities</option>
                    <option value="groceries">Groceries</option>
                    <option value="entertainment">Entertainment</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Frequency</label>
                <select
                  value={recurringForm.frequency}
                  onChange={(e) => setRecurringForm({ ...recurringForm, frequency: e.target.value as any })}
                  disabled={addingRecurring}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Start Date</label>
                  <input
                    type="date"
                    value={recurringForm.startDate}
                    onChange={(e) => setRecurringForm({ ...recurringForm, startDate: e.target.value })}
                    required
                    disabled={addingRecurring}
                  />
                </div>
                <div className="form-group">
                  <label>End Date (Optional)</label>
                  <input
                    type="date"
                    value={recurringForm.endDate}
                    onChange={(e) => setRecurringForm({ ...recurringForm, endDate: e.target.value })}
                    disabled={addingRecurring}
                  />
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddRecurring(false)}
                  disabled={addingRecurring}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={addingRecurring}
                >
                  {addingRecurring ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simplify Debts Modal */}
      {showSimplifyDebts && (
        <div className="modal-overlay" onClick={() => setShowSimplifyDebts(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Simplify Debts</h2>
              <button className="btn-close" onClick={() => setShowSimplifyDebts(false)}>×</button>
            </div>
            <p className="simplify-description">
              These optimized transactions will settle all debts with minimum payments.
            </p>
            {loadingSimplify ? (
              <p className="loading-text">Calculating...</p>
            ) : simplifiedTransactions.length === 0 ? (
              <div className="empty-state-small">
                <p>Everyone is settled up! No transactions needed.</p>
              </div>
            ) : (
              <div className="simplified-list">
                {simplifiedTransactions.map((tx, idx) => (
                  <div key={idx} className="simplified-item">
                    <div className="simplified-from">
                      <span className="user-avatar">{tx.from.name.charAt(0)}</span>
                      <span>{tx.from.name}</span>
                    </div>
                    <div className="simplified-arrow">→ pays →</div>
                    <div className="simplified-to">
                      <span className="user-avatar">{tx.to.name.charAt(0)}</span>
                      <span>{tx.to.name}</span>
                    </div>
                    <div className="simplified-amount">{formatCurrency(tx.amount)}</div>
                  </div>
                ))}
                <div className="simplified-summary">
                  <strong>{simplifiedTransactions.length}</strong> transaction{simplifiedTransactions.length !== 1 ? 's' : ''} needed to settle all debts
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Activity Feed Modal */}
      {showActivity && (
        <div className="modal-overlay" onClick={() => setShowActivity(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Recent Activity</h2>
              <button className="btn-close" onClick={() => setShowActivity(false)}>×</button>
            </div>
            {loadingActivity ? (
              <p className="loading-text">Loading activity...</p>
            ) : activities.length === 0 ? (
              <div className="empty-state-small">
                <p>No recent activity in this group.</p>
              </div>
            ) : (
              <div className="activity-list">
                {activities.map((activity) => (
                  <div key={activity.id} className="activity-item">
                    <div className="activity-icon">
                      {activity.type === 'expense' ? '💰' : activity.type === 'comment' ? '💬' : '✅'}
                    </div>
                    <div className="activity-content">
                      <p className="activity-message">{activity.message}</p>
                      <span className="activity-time">
                        {new Date(activity.timestamp).toLocaleDateString()} at{' '}
                        {new Date(activity.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Export Options Modal */}
      {showExportOptions && (
        <div className="modal-overlay" onClick={() => setShowExportOptions(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Export Expenses</h2>
            <p className="export-description">Choose your export format:</p>
            <div className="export-options">
              <button
                className="export-option-btn"
                onClick={handleExportCSV}
                disabled={exporting}
              >
                <span className="export-icon">📊</span>
                <span className="export-label">CSV File</span>
                <span className="export-desc">For Excel, Google Sheets</span>
              </button>
              <button
                className="export-option-btn"
                onClick={handleExportJSON}
                disabled={exporting}
              >
                <span className="export-icon">📄</span>
                <span className="export-label">JSON File</span>
                <span className="export-desc">For developers, apps</span>
              </button>
              <button
                className="export-option-btn"
                onClick={handleExportPDF}
                disabled={exporting}
              >
                <span className="export-icon">📑</span>
                <span className="export-label">PDF Report</span>
                <span className="export-desc">Printable document</span>
              </button>
            </div>
            {exporting && <p className="loading-text">Exporting...</p>}
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowExportOptions(false)}
                disabled={exporting}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Manager Modal */}
      {showCategoryManager && (
        <div className="modal-overlay" onClick={() => setShowCategoryManager(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Manage Categories</h2>
              <button className="btn-close" onClick={() => setShowCategoryManager(false)}>×</button>
            </div>

            <form onSubmit={handleAddCategory} className="category-form">
              <div className="form-row">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name"
                  className="category-name-input"
                />
                <input
                  type="text"
                  value={newCategoryIcon}
                  onChange={(e) => setNewCategoryIcon(e.target.value)}
                  placeholder="Icon"
                  className="category-icon-input"
                  maxLength={2}
                />
                <input
                  type="color"
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value)}
                  className="category-color-input"
                />
                <button type="submit" className="btn-primary">Add</button>
              </div>
            </form>

            <div className="categories-list">
              {categories.map((category) => (
                <div key={category.id} className="category-item" style={{ borderLeft: `4px solid ${category.color}` }}>
                  <span className="category-icon">{category.icon}</span>
                  <span className="category-name">{category.name}</span>
                  {category.isCustom && (
                    <button
                      className="btn-remove-small"
                      onClick={() => handleDeleteCategory(category.id as number)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Statistics Modal */}
      {showStatistics && (
        <div className="modal-overlay" onClick={() => setShowStatistics(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Group Statistics</h2>
              <button className="btn-close" onClick={() => setShowStatistics(false)}>×</button>
            </div>
            {loadingStatistics ? (
              <p className="loading-text">Loading statistics...</p>
            ) : statistics ? (
              <div className="statistics-content">
                {/* Summary Cards */}
                <div className="stats-summary">
                  <div className="stat-card">
                    <span className="stat-value">{formatCurrency(statistics.summary.totalExpenses)}</span>
                    <span className="stat-label">Total Expenses</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{statistics.summary.expenseCount}</span>
                    <span className="stat-label">Transactions</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{formatCurrency(statistics.summary.averageExpense)}</span>
                    <span className="stat-label">Average</span>
                  </div>
                </div>

                {/* Category Breakdown */}
                <div className="stats-section">
                  <h3>By Category</h3>
                  <div className="category-bars">
                    {statistics.categoryStats.map((cat) => (
                      <div key={cat.name} className="category-bar-item">
                        <div className="category-bar-header">
                          <span>{getCategoryIcon(cat.name.toLowerCase())} {cat.name}</span>
                          <span>{formatCurrency(cat.total)} ({cat.percentage}%)</span>
                        </div>
                        <div className="category-bar-track">
                          <div
                            className="category-bar-fill"
                            style={{ width: `${cat.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Monthly Trend */}
                <div className="stats-section">
                  <h3>Monthly Trend</h3>
                  <div className="monthly-chart">
                    {statistics.monthlyTrend.map((month) => {
                      const maxTotal = Math.max(...statistics.monthlyTrend.map(m => m.total));
                      const height = maxTotal > 0 ? (month.total / maxTotal) * 100 : 0;
                      return (
                        <div key={month.month} className="month-bar-container">
                          <div className="month-bar" style={{ height: `${height}%` }} />
                          <span className="month-label">{month.month}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Top Spenders */}
                <div className="stats-section">
                  <h3>Top Spenders</h3>
                  <div className="top-spenders-list">
                    {statistics.topSpenders.slice(0, 5).map((spender, idx) => (
                      <div key={spender.userId} className="spender-item">
                        <span className="spender-rank">#{idx + 1}</span>
                        <span className="spender-name">{spender.name}</span>
                        <span className="spender-amount">{formatCurrency(spender.total)}</span>
                        <span className="spender-count">({spender.count} expenses)</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Largest Expense */}
                {statistics.summary.largestExpense && (
                  <div className="stats-section">
                    <h3>Largest Expense</h3>
                    <div className="largest-expense">
                      <span className="largest-desc">{statistics.summary.largestExpense.description}</span>
                      <span className="largest-amount">{formatCurrency(statistics.summary.largestExpense.amount)}</span>
                      <span className="largest-date">{formatDate(statistics.summary.largestExpense.date)}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state-small">
                <p>No statistics available.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Item-Based Split Modal */}
      {showItemSplit && parsedReceipt && (
        <div className="modal-overlay" onClick={() => { setShowItemSplit(false); setParsedReceipt(null); setReceiptItems([]); setScannedReceiptFile(null); }}>
          <div className="modal modal-xl" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Split Receipt Items</h2>
              <button className="btn-close" onClick={() => { setShowItemSplit(false); setParsedReceipt(null); setReceiptItems([]); setScannedReceiptFile(null); }}>×</button>
            </div>

            {addExpenseError && (
              <div className="error-message">{addExpenseError}</div>
            )}

            <div className="item-split-container">
              {/* Receipt Summary */}
              <div className="receipt-summary">
                <h3>{parsedReceipt.suggestedDescription || 'Receipt'}</h3>
                <div className="receipt-totals">
                  <div className="total-row">
                    <span>Subtotal:</span>
                    <span>{formatCurrency(parsedReceipt.subtotal || receiptItems.reduce((sum, item) => sum + item.price, 0))}</span>
                  </div>
                  {parsedReceipt.tax > 0 && (
                    <div className="total-row">
                      <span>Tax:</span>
                      <span>{formatCurrency(parsedReceipt.tax)}</span>
                    </div>
                  )}
                  {parsedReceipt.taxBreakdown && Object.keys(parsedReceipt.taxBreakdown).length > 0 && (
                    <div className="tax-breakdown-section">
                      {Object.entries(parsedReceipt.taxBreakdown).map(([category, info]) => (
                        <div key={category} className="tax-breakdown-row">
                          <span className="tax-category-label">{category} Tax ({info.rate}%):</span>
                          <span>{formatCurrency(info.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {parsedReceipt.tip > 0 && (
                    <div className="total-row">
                      <span>Tip:</span>
                      <span>{formatCurrency(parsedReceipt.tip)}</span>
                    </div>
                  )}
                  <div className="total-row total-final">
                    <span>Total:</span>
                    <span>{formatCurrency(parsedReceipt.total)}</span>
                  </div>
                </div>
              </div>

              {/* Quick assign buttons */}
              <div className="quick-assign-section">
                <span className="quick-assign-label">Quick assign all items to:</span>
                <div className="quick-assign-buttons">
                  {group?.members?.map(member => (
                    <button
                      key={member.id}
                      className="quick-assign-btn"
                      onClick={() => assignAllItemsTo(member.id)}
                    >
                      {member.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* AI Suggestions Section */}
              {Object.keys(itemSuggestions).length > 0 && (
                <div className="ai-suggestions-section">
                  <div className="ai-suggestions-header">
                    <span className="ai-badge">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                      </svg>
                      AI Suggestions
                    </span>
                    <button
                      className="btn-apply-suggestions"
                      onClick={applyAllSuggestions}
                      disabled={loadingSuggestions}
                    >
                      Apply All (70%+ confidence)
                    </button>
                  </div>
                  {loadingSuggestions && (
                    <div className="suggestions-loading">
                      <span className="spinner-small"></span>
                      Analyzing items...
                    </div>
                  )}
                </div>
              )}

              {/* Items List with Member Assignment */}
              <div className="items-assignment-container">
                <h4 className="items-section-title">Receipt Items</h4>
                <div className="items-list-full">
                  {receiptItems.map(item => (
                    <div
                      key={item.id}
                      className={`receipt-item-full ${item.assignedTo.length > 0 ? 'assigned' : ''}`}
                    >
                      <div className="item-content">
                        <div className="item-left">
                          <span className="item-name">{item.name}</span>
                          <div className="item-assignment-pills">
                            {group?.members?.map(member => {
                              const itemIdx = receiptItems.findIndex(i => i.id === item.id);
                              const suggestion = itemSuggestions[itemIdx]?.find(s => s.userId === member.id);
                              const isActive = item.assignedTo.includes(member.id);
                              return (
                                <button
                                  key={member.id}
                                  className={`assignment-pill ${isActive ? 'active' : ''} ${suggestion && !isActive ? 'suggested' : ''}`}
                                  onClick={() => toggleItemAssignment(item.id, member.id)}
                                  title={suggestion?.aiReason || member.name}
                                >
                                  {member.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                  {suggestion && !isActive && (
                                    <span className="suggestion-badge">{Math.round(suggestion.confidence * 100)}%</span>
                                  )}
                                </button>
                              );
                            })}
                            {item.assignedTo.length > 1 && (
                              <span className="split-indicator-inline">
                                Split {item.assignedTo.length} ways
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="item-right">
                          <div className="item-price-container">
                            <span className="item-price">{formatCurrency(item.price)}</span>
                            {item.taxCategory && (
                              <span className="item-tax-badge" title={`Tax: ${formatCurrency(item.taxAmount || 0)}`}>
                                {item.taxCategory}
                              </span>
                            )}
                          </div>
                          {item.taxAmount && item.taxAmount > 0 && (
                            <span className="item-tax-amount">+{formatCurrency(item.taxAmount)} tax</span>
                          )}
                          {item.assignedTo.length > 1 && (
                            <span className="item-price-per">
                              {formatCurrency((item.price + (item.taxAmount || 0)) / item.assignedTo.length)}/person
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => { setShowItemSplit(false); setParsedReceipt(null); setReceiptItems([]); setScannedReceiptFile(null); }}
                disabled={addingExpense}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleCreateItemSplitExpense}
                disabled={addingExpense || receiptItems.every(item => item.assignedTo.length === 0)}
              >
                {addingExpense ? 'Creating...' : 'Create Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Gallery */}
      <ReceiptGallery
        groupId={Number(groupId)}
        isOpen={showGallery}
        onClose={() => setShowGallery(false)}
      />

      {/* Budget Manager */}
      <BudgetManager
        groupId={Number(groupId)}
        isOpen={showBudgets}
        onClose={() => setShowBudgets(false)}
      />

      {/* Members List Modal */}
      {showMembersModal && (
        <div className="modal-overlay" onClick={() => setShowMembersModal(false)}>
          <div className="modal-content modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Group Members</h2>
              <button className="btn-close" onClick={() => setShowMembersModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="members-list">
                {group.members && group.members.length > 0 ? (
                  group.members.map((member: GroupMember) => (
                    <div key={member.id} className="member-item">
                      <div className="member-avatar">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="member-info">
                        <div className="member-name">{member.name}</div>
                        {member.id === group.createdBy && (
                          <div className="member-badge">Owner</div>
                        )}
                      </div>
                      {user?.id === group.createdBy && member.id !== user.id && (
                        <button
                          className="btn-remove-small"
                          onClick={() => handleRemoveMember(member.id)}
                          style={{ marginLeft: 'auto', color: '#ef4444' }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="empty-state">No members found</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Image Modal */}
      {enlargedImage && (
        <div className="image-modal-overlay" onClick={() => setEnlargedImage(null)}>
          <div className="image-modal-content" onClick={(e) => e.stopPropagation()}>
            <button className="image-modal-close" onClick={() => setEnlargedImage(null)}>
              ×
            </button>
            <AuthenticatedImage src={enlargedImage} alt="Enlarged attachment" className="image-modal-img" />
          </div>
        </div>
      )}

      {/* AI Expense Capture Modal */}
      {showAICapture && (
        <AIExpenseCapture
          groupId={Number(groupId)}
          onExpenseParsed={handleAIParsedExpense}
          onClose={() => setShowAICapture(false)}
        />
      )}

      {/* Smart Settlement Modal */}
      <SmartSettlement
        groupId={Number(groupId)}
        isOpen={showSmartSettlement}
        onClose={() => setShowSmartSettlement(false)}
        onSettlementComplete={fetchGroupData}
      />
    </div>
  );
};

function getCategoryIcon(category: string): string {
  const icons: Record<string, string> = {
    food: '🍔',
    groceries: '🛒',
    transport: '🚗',
    entertainment: '🎬',
    utilities: '💡',
    rent: '🏠',
    shopping: '🛍️',
    settlement: '💰',
    other: '📦',
  };
  return icons[category] || '📦';
}

export default GroupDetail;


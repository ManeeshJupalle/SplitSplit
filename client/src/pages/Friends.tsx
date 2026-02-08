import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import BottomNavigation from '../components/BottomNavigation';
import CustomDropdown from '../components/CustomDropdown';
import { groupsAPI, expensesAPI, GroupMember, aiAPI, friendExpensesAPI, Friend } from '../utils/api';
import './Friends.css';

const Friends: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [friendPhone, setFriendPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);

  // Expense creation states
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [selectedFriendId, setSelectedFriendId] = useState<number | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'other',
    splitType: 'equal'
  });
  const [addingExpense, setAddingExpense] = useState(false);
  const [addExpenseError, setAddExpenseError] = useState('');

  // Custom split amounts (for you and friend)
  const [customSplitYou, setCustomSplitYou] = useState('');
  const [customSplitFriend, setCustomSplitFriend] = useState('');

  // Receipt scanning states
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchFriends = async () => {
    try {
      setLoading(true);
      setError('');

      // Map to store unique friends and their cumulative balances
      const friendsMap = new Map<number, Friend>();

      // 1. Fetch friends from groups
      const { groups } = await groupsAPI.getAll();
      for (const group of groups) {
        const { group: groupDetail } = await groupsAPI.getById(group.id);
        const { balances } = await expensesAPI.getGroupBalances(group.id);

        if (groupDetail.members) {
          groupDetail.members.forEach((member: GroupMember) => {
            if (member.id !== user?.id) {
              const memberBalance = balances.find(b => b.userId === member.id);
              const balanceAmount = memberBalance?.balance || 0;

              if (friendsMap.has(member.id)) {
                const existingFriend = friendsMap.get(member.id)!;
                existingFriend.balance += balanceAmount;
              } else {
                friendsMap.set(member.id, {
                  id: member.id,
                  name: member.name,
                  phoneNumber: member.phoneNumber,
                  balance: balanceAmount,
                  expenseCount: 0
                });
              }
            }
          });
        }
      }

      // 2. Fetch friends from friend-to-friend expenses
      const { friends: friendExpenseFriends } = await friendExpensesAPI.getFriends();
      friendExpenseFriends.forEach((friend) => {
        if (friendsMap.has(friend.id)) {
          // Friend exists from groups - add friend expense balance
          const existingFriend = friendsMap.get(friend.id)!;
          existingFriend.balance += friend.balance;
        } else {
          // New friend from friend expenses only
          friendsMap.set(friend.id, friend);
        }
      });

      // Convert map to array and sort by name
      const friendsArray = Array.from(friendsMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      setFriends(friendsArray);
    } catch (err: any) {
      console.error('Error fetching friends:', err);
      setError('Failed to load friends');
    } finally {
      setLoading(false);
    }
  };

  // Fetch all group members and friend-to-friend expense friends
  useEffect(() => {
    if (user?.id) {
      fetchFriends();
    }
  }, [user?.id]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // TODO: Implement API call to add friend
      console.log('Adding friend:', friendPhone);
      setShowAddFriend(false);
      setFriendPhone('');
    } catch (err: any) {
      setError(err.message || 'Failed to add friend');
    } finally {
      setLoading(false);
    }
  };

  const handleFriendClick = (friendId: number) => {
    navigate(`/friends/${friendId}`);
  };

  const formatBalance = (balance: number) => {
    if (balance > 0) {
      return { text: `owes you $${balance.toFixed(2)}`, className: 'balance-positive' };
    } else if (balance < 0) {
      return { text: `you owe $${Math.abs(balance).toFixed(2)}`, className: 'balance-negative' };
    } else {
      return { text: 'settled up', className: 'balance-settled' };
    }
  };

  // Handle receipt file selection and scanning
  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanningReceipt(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const result = await aiAPI.parseReceipt(formData);

      if (result.items && result.items.length > 0) {
        const totalAmount = result.items.reduce((sum: number, item: any) => sum + item.price, 0);
        setExpenseForm({
          ...expenseForm,
          description: result.merchantName || 'Receipt expense',
          amount: totalAmount.toFixed(2)
        });
      }

      setShowAddExpense(true);
    } catch (error) {
      console.error('Receipt scanning error:', error);
      alert('Failed to scan receipt. You can still add the expense manually.');
      setShowAddExpense(true);
    } finally {
      setScanningReceipt(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Handle adding expense
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFriendId || selectedFriendId === 0) {
      setAddExpenseError('Please select a friend');
      return;
    }

    // Validate custom split amounts if custom split type is selected
    if (expenseForm.splitType === 'custom') {
      const yourAmount = parseFloat(customSplitYou) || 0;
      const friendAmount = parseFloat(customSplitFriend) || 0;
      const totalAmount = parseFloat(expenseForm.amount) || 0;
      const splitTotal = yourAmount + friendAmount;

      if (yourAmount <= 0 || friendAmount <= 0) {
        setAddExpenseError('Both split amounts must be greater than 0');
        return;
      }

      if (Math.abs(splitTotal - totalAmount) >= 0.01) {
        setAddExpenseError(`Split amounts ($${splitTotal.toFixed(2)}) must equal the total amount ($${totalAmount.toFixed(2)})`);
        return;
      }
    }

    setAddingExpense(true);
    setAddExpenseError('');

    try {
      // Create friend-to-friend expense
      await friendExpensesAPI.create({
        description: expenseForm.description,
        amount: parseFloat(expenseForm.amount),
        category: expenseForm.category,
        friendId: selectedFriendId,
        splitType: expenseForm.splitType as 'equal' | 'custom',
        ...(expenseForm.splitType === 'custom' && {
          yourAmount: parseFloat(customSplitYou),
          friendAmount: parseFloat(customSplitFriend)
        })
      });

      // Reset form and close modal
      setShowAddExpense(false);
      setExpenseForm({
        description: '',
        amount: '',
        category: 'other',
        splitType: 'equal'
      });
      setSelectedFriendId(null);
      setCustomSplitYou('');
      setCustomSplitFriend('');

      // Refresh friends list to update balances
      await fetchFriends();
    } catch (err: any) {
      setAddExpenseError(err.response?.data?.error || err.message || 'Failed to add expense');
    } finally {
      setAddingExpense(false);
    }
  };

  return (
    <div className="friends-page page-with-bottom-nav">
      <div className="friends-header">
        <h1>Friends</h1>
      </div>

      <div className="friends-container">
        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading friends...</p>
          </div>
        ) : error ? (
          <div className="error-state">
            <div className="error-icon">⚠️</div>
            <h2>Error</h2>
            <p>{error}</p>
            <button
              className="btn-primary"
              onClick={fetchFriends}
            >
              Try Again
            </button>
          </div>
        ) : friends.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#d1d1d6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
            </div>
            <h2>No friends yet</h2>
            <p>Join or create groups to connect with friends</p>
            <button
              className="btn-primary"
              onClick={() => navigate('/groups')}
            >
              Go to Groups
            </button>
          </div>
        ) : (
          <div className="friends-list">
            {friends.map((friend) => {
              const balance = formatBalance(friend.balance);
              return (
                <div
                  key={friend.id}
                  className="friend-card"
                  onClick={() => handleFriendClick(friend.id)}
                >
                  <div className="friend-avatar">
                    {friend.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="friend-info">
                    <h3>{friend.name}</h3>
                    <p className="friend-phone">{friend.phoneNumber}</p>
                  </div>
                  <div className={`friend-balance ${balance.className}`}>
                    {balance.text}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAddFriend && (
        <div className="modal-overlay" onClick={() => setShowAddFriend(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Add Friend</h2>

            {error && (
              <div className="error-message">
                {error}
              </div>
            )}

            <form onSubmit={handleAddFriend}>
              <div className="form-group">
                <label htmlFor="friendPhone">Friend's Phone Number</label>
                <input
                  type="tel"
                  id="friendPhone"
                  value={friendPhone}
                  onChange={(e) => setFriendPhone(e.target.value)}
                  placeholder="+1234567890"
                  required
                  disabled={loading}
                />
                <small className="form-help">Include country code (e.g., +1 for US)</small>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddFriend(false)}
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={loading}
                >
                  {loading ? 'Adding...' : 'Add Friend'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hidden file input for receipt scanning */}
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleReceiptChange}
        accept="image/*"
        style={{ display: 'none' }}
      />

      {/* Floating Action Buttons */}
      {friends.length > 0 && (
        <div className="fab-container">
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
      )}

      {/* Add Expense Modal */}
      {showAddExpense && (
        <div className="modal-overlay" onClick={() => setShowAddExpense(false)}>
          <div className="modal modal-large" onClick={(e) => e.stopPropagation()}>
            <h2>Add Expense with Friend</h2>
            <form onSubmit={handleAddExpense}>
              {addExpenseError && (
                <div className="error-message">{addExpenseError}</div>
              )}

              <div className="form-group">
                <label>Select Friend</label>
                <CustomDropdown
                  value={selectedFriendId?.toString() || ''}
                  onChange={(value) => setSelectedFriendId(value ? Number(value) : null)}
                  options={[
                    { value: '', label: 'Choose a friend...' },
                    ...friends.map((friend) => ({
                      value: friend.id.toString(),
                      label: friend.name
                    }))
                  ]}
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <input
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, description: e.target.value })
                  }
                  placeholder="What was this expense for?"
                  required
                  disabled={addingExpense}
                />
              </div>

              <div className="form-row">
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
                    placeholder="0.00"
                    required
                    disabled={addingExpense}
                  />
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <CustomDropdown
                    value={expenseForm.category}
                    onChange={(value) =>
                      setExpenseForm({ ...expenseForm, category: value })
                    }
                    options={[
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
                </div>
              </div>

              <div className="form-group">
                <label>Split Type</label>
                <div className="split-type-buttons">
                  <button
                    type="button"
                    className={`split-type-btn ${expenseForm.splitType === 'equal' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'equal' })}
                  >
                    Equal Split
                  </button>
                  <button
                    type="button"
                    className={`split-type-btn ${expenseForm.splitType === 'custom' ? 'active' : ''}`}
                    onClick={() => setExpenseForm({ ...expenseForm, splitType: 'custom' })}
                  >
                    Custom
                  </button>
                </div>
                <small className="form-help">
                  {expenseForm.splitType === 'equal'
                    ? 'The expense will be split equally between you and your friend'
                    : 'You can specify custom amounts for each person'}
                </small>
              </div>

              {/* Custom Split Details */}
              {expenseForm.splitType === 'custom' && selectedFriendId && (
                <div className="custom-split-section">
                  <div className="split-member">
                    <span className="member-name">You ({user?.name})</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={customSplitYou}
                      onChange={(e) => setCustomSplitYou(e.target.value)}
                      placeholder="0.00"
                      className="split-input"
                    />
                  </div>
                  <div className="split-member">
                    <span className="member-name">
                      {friends.find(f => f.id === selectedFriendId)?.name || 'Friend'}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={customSplitFriend}
                      onChange={(e) => setCustomSplitFriend(e.target.value)}
                      placeholder="0.00"
                      className="split-input"
                    />
                  </div>
                  <div className="split-total">
                    Total: ${((parseFloat(customSplitYou) || 0) + (parseFloat(customSplitFriend) || 0)).toFixed(2)}
                    {expenseForm.amount && (
                      <span className={
                        Math.abs((parseFloat(customSplitYou) || 0) + (parseFloat(customSplitFriend) || 0) - parseFloat(expenseForm.amount)) < 0.01
                          ? 'total-valid'
                          : 'total-invalid'
                      }>
                        {Math.abs((parseFloat(customSplitYou) || 0) + (parseFloat(customSplitFriend) || 0) - parseFloat(expenseForm.amount)) < 0.01
                          ? ' ✓'
                          : ` (should equal $${expenseForm.amount})`}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddExpense(false)}
                  disabled={addingExpense}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={addingExpense}
                >
                  {addingExpense ? 'Adding...' : 'Add Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Friend Button - At the bottom */}
      <button
        className="btn-add-friend btn-add-friend-bottom"
        onClick={() => setShowAddFriend(true)}
      >
        + Add Friend
      </button>

      <BottomNavigation />
    </div>
  );
};

export default Friends;

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { groupsAPI, expensesAPI, Expense } from '../utils/api';
import './FriendDetail.css';

interface FriendExpense extends Expense {
  groupName: string;
}

interface GroupBalance {
  groupId: number;
  groupName: string;
  balance: number;
}

const FriendDetail: React.FC = () => {
  const { friendId } = useParams<{ friendId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [expenses, setExpenses] = useState<FriendExpense[]>([]);
  const [groupBalances, setGroupBalances] = useState<GroupBalance[]>([]);
  const [totalBalance, setTotalBalance] = useState(0);

  useEffect(() => {
    const fetchFriendData = async () => {
      if (!friendId || !user?.id) return;

      try {
        setLoading(true);
        setError('');

        const parsedFriendId = parseInt(friendId);

        // Fetch all groups
        const { groups } = await groupsAPI.getAll();

        let allExpenses: FriendExpense[] = [];
        let balances: GroupBalance[] = [];
        let total = 0;
        let foundFriend = false;

        // Process each group to find shared expenses with this friend
        for (const group of groups) {
          const { group: groupDetail } = await groupsAPI.getById(group.id);

          // Check if friend is in this group
          const friendMember = groupDetail.members?.find(m => m.id === parsedFriendId);

          if (friendMember) {
            if (!foundFriend) {
              setFriendName(friendMember.name);
              setFriendPhone(friendMember.phoneNumber);
              foundFriend = true;
            }

            // Fetch expenses for this group
            const { expenses: groupExpenses } = await expensesAPI.getGroupExpenses(group.id);

            // Filter expenses that involve both current user and the friend
            const sharedExpenses = groupExpenses.filter(expense => {
              const involvesFriend = expense.splitWith.some(s => s.id === parsedFriendId);
              const involvesUser = expense.paidBy === user.id ||
                                   expense.splitWith.some(s => s.id === user.id);
              return involvesFriend && involvesUser;
            });

            // Add group name to each expense
            const expensesWithGroup = sharedExpenses.map(exp => ({
              ...exp,
              groupName: group.name,
            }));

            allExpenses = [...allExpenses, ...expensesWithGroup];

            // Fetch balance for this group
            const { balances: groupBalanceData } = await expensesAPI.getGroupBalances(group.id);
            const friendBalance = groupBalanceData.find(b => b.userId === parsedFriendId);

            if (friendBalance && friendBalance.balance !== 0) {
              balances.push({
                groupId: group.id,
                groupName: group.name,
                balance: friendBalance.balance,
              });
              total += friendBalance.balance;
            }
          }
        }

        if (!foundFriend) {
          setError('Friend not found');
          return;
        }

        // Sort expenses by date (most recent first)
        allExpenses.sort((a, b) =>
          new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime()
        );

        setExpenses(allExpenses);
        setGroupBalances(balances);
        setTotalBalance(total);
      } catch (err: any) {
        console.error('Error fetching friend data:', err);
        setError('Failed to load friend details');
      } finally {
        setLoading(false);
      }
    };

    fetchFriendData();
  }, [friendId, user?.id]);

  const formatBalance = (balance: number) => {
    if (balance > 0) {
      return { text: `owes you $${balance.toFixed(2)}`, className: 'balance-positive' };
    } else if (balance < 0) {
      return { text: `you owe $${Math.abs(balance).toFixed(2)}`, className: 'balance-negative' };
    } else {
      return { text: 'settled up', className: 'balance-settled' };
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) return 'Today';
    if (diffInDays === 1) return 'Yesterday';
    if (diffInDays < 7) return `${diffInDays} days ago`;

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getExpenseAmount = (expense: Expense) => {
    // Calculate how much this expense affects the balance between user and friend
    const friendSplit = expense.splitWith.find(s => s.id === parseInt(friendId!));
    const userSplit = expense.splitWith.find(s => s.id === user?.id);

    if (expense.paidBy === user?.id && friendSplit) {
      // User paid, friend owes
      return { amount: friendSplit.ExpenseSplit.amountOwed, type: 'lent' as const };
    } else if (expense.paidBy === parseInt(friendId!) && userSplit) {
      // Friend paid, user owes
      return { amount: userSplit.ExpenseSplit.amountOwed, type: 'borrowed' as const };
    }

    return { amount: 0, type: 'none' as const };
  };

  if (loading) {
    return (
      <div className="friend-detail-page">
        <header className="friend-detail-header">
          <button className="back-btn" onClick={() => navigate('/friends')}>
            ← Back
          </button>
          <h1>Loading...</h1>
        </header>
        <div className="friend-detail-content">
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading friend details...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="friend-detail-page">
        <header className="friend-detail-header">
          <button className="back-btn" onClick={() => navigate('/friends')}>
            ← Back
          </button>
          <h1>Error</h1>
        </header>
        <div className="friend-detail-content">
          <div className="error-state">
            <div className="error-icon">⚠️</div>
            <h2>Error</h2>
            <p>{error}</p>
            <button className="btn-primary" onClick={() => navigate('/friends')}>
              Back to Friends
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalBalanceFormatted = formatBalance(totalBalance);

  return (
    <div className="friend-detail-page">
      <header className="friend-detail-header">
        <button className="back-btn" onClick={() => navigate('/friends')}>
          ← Back
        </button>
        <h1>Friend Details</h1>
      </header>

      <div className="friend-detail-content">
        {/* Friend Info Card */}
        <div className="friend-info-card">
          <div className="friend-avatar-large">
            {friendName.charAt(0).toUpperCase()}
          </div>
          <h2 className="friend-name-large">{friendName}</h2>
          <p className="friend-phone-large">{friendPhone}</p>
          <div className={`total-balance ${totalBalanceFormatted.className}`}>
            {totalBalanceFormatted.text}
          </div>
        </div>

        {/* Group Balances */}
        {groupBalances.length > 0 && (
          <section className="balance-section">
            <h3 className="section-title">Balance by Group</h3>
            <div className="group-balances-list">
              {groupBalances.map(gb => {
                const balanceInfo = formatBalance(gb.balance);
                return (
                  <div
                    key={gb.groupId}
                    className="group-balance-item"
                    onClick={() => navigate(`/groups/${gb.groupId}`)}
                  >
                    <div className="group-balance-info">
                      <span className="group-name">{gb.groupName}</span>
                    </div>
                    <span className={`group-balance ${balanceInfo.className}`}>
                      {balanceInfo.text}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Shared Expenses */}
        <section className="expenses-section">
          <h3 className="section-title">
            Shared Expenses ({expenses.length})
          </h3>

          {expenses.length === 0 ? (
            <div className="empty-expenses">
              <p>No shared expenses yet</p>
            </div>
          ) : (
            <div className="expenses-list">
              {expenses.map(expense => {
                const expenseInfo = getExpenseAmount(expense);
                return (
                  <div
                    key={expense.id}
                    className="expense-item"
                    onClick={() => navigate(`/groups/${expense.groupId}`)}
                  >
                    <div className="expense-icon">
                      {expense.category === 'Food' ? '🍔' :
                       expense.category === 'Transport' ? '🚗' :
                       expense.category === 'Entertainment' ? '🎬' :
                       expense.category === 'Shopping' ? '🛍️' :
                       expense.category === 'Utilities' ? '💡' :
                       expense.category === 'Housing' ? '🏠' :
                       expense.category === 'Healthcare' ? '⚕️' :
                       '💰'}
                    </div>
                    <div className="expense-details">
                      <h4 className="expense-description">{expense.description}</h4>
                      <p className="expense-meta">
                        {expense.groupName} • {formatDate(expense.expenseDate)}
                      </p>
                      <p className="expense-total">Total: ${expense.amount.toFixed(2)}</p>
                    </div>
                    {expenseInfo.type !== 'none' && (
                      <div className={`expense-amount ${
                        expenseInfo.type === 'lent' ? 'amount-positive' : 'amount-negative'
                      }`}>
                        <span className="amount-label">
                          {expenseInfo.type === 'lent' ? 'you lent' : 'you borrowed'}
                        </span>
                        <span className="amount-value">
                          ${expenseInfo.amount.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Settle Up Button */}
        {totalBalance !== 0 && (
          <div className="settle-up-section">
            <button className="btn-settle-up">
              {totalBalance > 0 ? 'Request Settlement' : 'Settle Up'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FriendDetail;

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { groupsAPI, expensesAPI, Group, Expense } from '../utils/api';
import BottomNavigation from '../components/BottomNavigation';
import './Activity.css';

interface GroupStats {
  groupId: number;
  groupName: string;
  totalExpenses: number;
  yourSpent: number;
  yourShare: number;
  expenseCount: number;
}

interface CategoryStats {
  category: string;
  total: number;
  count: number;
  percentage: number;
}

interface MonthlyStats {
  month: string;
  total: number;
  count: number;
}

const Activity: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [groupStats, setGroupStats] = useState<GroupStats[]>([]);
  const [categoryStats, setCategoryStats] = useState<CategoryStats[]>([]);
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats[]>([]);
  const [totalSpent, setTotalSpent] = useState(0);
  const [totalOwed, setTotalOwed] = useState(0);
  const [totalOwe, setTotalOwe] = useState(0);
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'year' | 'all'>('month');

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (allExpenses.length > 0) {
      calculateStats();
    }
  }, [allExpenses, timeRange]);

  const loadData = async () => {
    try {
      setLoading(true);
      const { groups: fetchedGroups } = await groupsAPI.getAll();
      setGroups(fetchedGroups);

      const expensesPromises = fetchedGroups.map((g) =>
        expensesAPI.getGroupExpenses(g.id)
      );
      const expensesResults = await Promise.all(expensesPromises);

      const all: Expense[] = [];
      expensesResults.forEach((result, index) => {
        result.expenses.forEach((exp) => {
          all.push({ ...exp, groupId: fetchedGroups[index].id });
        });
      });

      setAllExpenses(all);

      let owed = 0;
      let owe = 0;
      fetchedGroups.forEach((g) => {
        if (g.yourBalance > 0) {
          owed += g.yourBalance;
        } else {
          owe += Math.abs(g.yourBalance);
        }
      });
      setTotalOwed(owed);
      setTotalOwe(owe);
    } catch (err) {
      console.error('Failed to load statistics:', err);
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = () => {
    const now = new Date();
    let startDate: Date | null = null;

    if (timeRange === 'week') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeRange === 'month') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (timeRange === 'year') {
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    }

    const filteredExpenses = startDate
      ? allExpenses.filter((exp) => new Date(exp.expenseDate) >= startDate!)
      : allExpenses;

    const youPaid = filteredExpenses.filter((exp) => exp.paidBy === user?.id);
    const total = youPaid.reduce((sum, exp) => sum + exp.amount, 0);
    setTotalSpent(total);

    const groupMap = new Map<number, GroupStats>();
    filteredExpenses.forEach((exp) => {
      const group = groups.find((g) => g.id === exp.groupId);
      if (!group) return;

      if (!groupMap.has(exp.groupId)) {
        groupMap.set(exp.groupId, {
          groupId: exp.groupId,
          groupName: group.name,
          totalExpenses: 0,
          yourSpent: 0,
          yourShare: 0,
          expenseCount: 0,
        });
      }

      const stats = groupMap.get(exp.groupId)!;
      stats.totalExpenses += exp.amount;
      stats.expenseCount += 1;
      if (exp.paidBy === user?.id) {
        stats.yourSpent += exp.amount;
      }
      stats.yourShare += exp.yourAmount || 0;
    });

    setGroupStats(Array.from(groupMap.values()).sort((a, b) => b.totalExpenses - a.totalExpenses));

    const categoryMap = new Map<string, { total: number; count: number }>();
    filteredExpenses.forEach((exp) => {
      const cat = exp.category || 'other';
      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, { total: 0, count: 0 });
      }
      const stats = categoryMap.get(cat)!;
      stats.total += exp.amount;
      stats.count += 1;
    });

    const totalAmount = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    const catStats: CategoryStats[] = Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        total: data.total,
        count: data.count,
        percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);

    setCategoryStats(catStats);

    const monthMap = new Map<string, { total: number; count: number }>();
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

    allExpenses
      .filter((exp) => new Date(exp.expenseDate) >= sixMonthsAgo)
      .forEach((exp) => {
        const date = new Date(exp.expenseDate);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (!monthMap.has(monthKey)) {
          monthMap.set(monthKey, { total: 0, count: 0 });
        }
        const stats = monthMap.get(monthKey)!;
        stats.total += exp.amount;
        stats.count += 1;
      });

    const monthly: MonthlyStats[] = Array.from(monthMap.entries())
      .map(([month, data]) => ({
        month,
        total: data.total,
        count: data.count,
      }))
      .sort((a, b) => a.month.localeCompare(b.month));

    setMonthlyStats(monthly);
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatMonth = (monthStr: string) => {
    const [year, month] = monthStr.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  // SVG Icon Components for Categories
  const BoxIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
      <line x1="12" y1="22.08" x2="12" y2="12"></line>
    </svg>
  );

  const ShoppingCartIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1"></circle>
      <circle cx="20" cy="21" r="1"></circle>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
    </svg>
  );

  const FoodIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="7"></circle>
      <path d="M12 15v6"></path>
      <path d="M8 19h8"></path>
    </svg>
  );

  const TransportIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="3" width="15" height="13"></rect>
      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
      <circle cx="5.5" cy="18.5" r="2.5"></circle>
      <circle cx="18.5" cy="18.5" r="2.5"></circle>
    </svg>
  );

  const EntertainmentIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polygon points="10 8 16 12 10 16 10 8"></polygon>
    </svg>
  );

  const UtilitiesIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
    </svg>
  );

  const RentIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
      <polyline points="9 22 9 12 15 12 15 22"></polyline>
    </svg>
  );

  const ShoppingBagIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
      <line x1="3" y1="6" x2="21" y2="6"></line>
      <path d="M16 10a4 4 0 0 1-8 0"></path>
    </svg>
  );

  const getCategoryIcon = (category: string) => {
    const icons: Record<string, JSX.Element> = {
      food: <FoodIcon />,
      groceries: <ShoppingCartIcon />,
      transport: <TransportIcon />,
      entertainment: <EntertainmentIcon />,
      utilities: <UtilitiesIcon />,
      rent: <RentIcon />,
      shopping: <ShoppingBagIcon />,
      settlement: <BoxIcon />,
      other: <BoxIcon />,
    };
    return icons[category] || <BoxIcon />;
  };

  const getCategoryName = (category: string): string => {
    const names: Record<string, string> = {
      food: 'Food & Drinks',
      groceries: 'Groceries',
      transport: 'Transport',
      entertainment: 'Entertainment',
      utilities: 'Utilities',
      rent: 'Rent',
      shopping: 'Shopping',
      settlement: 'Settlements',
      other: 'Other',
    };
    return names[category] || category;
  };

  if (loading) {
    return (
      <div className="activity-page page-with-bottom-nav">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading activity...</p>
        </div>
        <BottomNavigation />
      </div>
    );
  }

  return (
    <div className="activity-page page-with-bottom-nav">
      <div className="activity-header">
        <div className="header-content">
          <h1>Activity</h1>
        </div>
      </div>

      <div className="activity-container">
        {/* Time Range Filter */}
        <div className="time-filter">
          <button
            className={`time-btn ${timeRange === 'week' ? 'active' : ''}`}
            onClick={() => setTimeRange('week')}
          >
            Week
          </button>
          <button
            className={`time-btn ${timeRange === 'month' ? 'active' : ''}`}
            onClick={() => setTimeRange('month')}
          >
            Month
          </button>
          <button
            className={`time-btn ${timeRange === 'year' ? 'active' : ''}`}
            onClick={() => setTimeRange('year')}
          >
            Year
          </button>
          <button
            className={`time-btn ${timeRange === 'all' ? 'active' : ''}`}
            onClick={() => setTimeRange('all')}
          >
            All Time
          </button>
        </div>

        {/* Overview Cards */}
        <div className="stats-overview">
          <div className="stat-card">
            <span className="stat-label">You Spent</span>
            <span className="stat-value">{formatCurrency(totalSpent)}</span>
          </div>
          <div className="stat-card positive">
            <span className="stat-label">You're Owed</span>
            <span className="stat-value">{formatCurrency(totalOwed)}</span>
          </div>
          <div className="stat-card negative">
            <span className="stat-label">You Owe</span>
            <span className="stat-value">{formatCurrency(totalOwe)}</span>
          </div>
        </div>

        {/* Category Breakdown */}
        <section className="stats-section">
          <h2>Spending by Category</h2>
          {categoryStats.length === 0 ? (
            <div className="empty-state-section">
              <p>No expenses in this time period</p>
            </div>
          ) : (
            <div className="category-list">
              {categoryStats.map((cat) => (
                <div key={cat.category} className="category-item">
                  <div className="category-icon">
                    {getCategoryIcon(cat.category)}
                  </div>
                  <div className="category-info">
                    <span className="category-name">{getCategoryName(cat.category)}</span>
                    <span className="category-count">{cat.count} expense{cat.count !== 1 ? 's' : ''}</span>
                  </div>
                  <span className="category-amount">{formatCurrency(cat.total)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Group Breakdown */}
        <section className="stats-section">
          <h2>Spending by Group</h2>
          {groupStats.length === 0 ? (
            <div className="empty-state-section">
              <p>No group expenses in this time period</p>
            </div>
          ) : (
            <div className="group-stats-list">
              {groupStats.map((g) => (
                <div
                  key={g.groupId}
                  className="group-stat-card"
                  onClick={() => navigate(`/groups/${g.groupId}`)}
                >
                  <div className="group-stat-header">
                    <span className="group-stat-name">{g.groupName}</span>
                    <span className="group-stat-total">{formatCurrency(g.totalExpenses)}</span>
                  </div>
                  <div className="group-stat-details">
                    <span>{g.expenseCount} expense{g.expenseCount !== 1 ? 's' : ''}</span>
                    <span>You paid: {formatCurrency(g.yourSpent)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Monthly Trend */}
        <section className="stats-section">
          <h2>Monthly Trend</h2>
          {monthlyStats.length === 0 ? (
            <div className="empty-state-section">
              <p>No expense history</p>
            </div>
          ) : (
            <div className="monthly-chart">
              {monthlyStats.map((m) => {
                const maxTotal = Math.max(...monthlyStats.map((s) => s.total));
                const height = maxTotal > 0 ? (m.total / maxTotal) * 100 : 0;

                return (
                  <div key={m.month} className="month-bar-container">
                    <div className="month-bar" style={{ height: `${height}%` }}>
                      <span className="month-amount">{formatCurrency(m.total)}</span>
                    </div>
                    <span className="month-label">{formatMonth(m.month)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Activity;

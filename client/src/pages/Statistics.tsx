import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { groupsAPI, expensesAPI, Group, Expense } from '../utils/api';
import './Statistics.css';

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

const Statistics: React.FC = () => {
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

      // Fetch expenses from all groups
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

      // Calculate overall balances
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

    // Filter expenses by time range
    const filteredExpenses = startDate
      ? allExpenses.filter((exp) => new Date(exp.expenseDate) >= startDate!)
      : allExpenses;

    // Calculate total spent (expenses you paid)
    const youPaid = filteredExpenses.filter((exp) => exp.paidBy === user?.id);
    const total = youPaid.reduce((sum, exp) => sum + exp.amount, 0);
    setTotalSpent(total);

    // Group stats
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

    // Category stats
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

    // Monthly stats (last 6 months)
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

  const getCategoryIcon = (category: string): string => {
    const icons: Record<string, string> = {
      food: '&#127828;',
      groceries: '&#128722;',
      transport: '&#128663;',
      entertainment: '&#127909;',
      utilities: '&#128161;',
      rent: '&#127968;',
      shopping: '&#128717;',
      settlement: '&#128176;',
      other: '&#128230;',
    };
    return icons[category] || '&#128230;';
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
      <div className="statistics-container">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading statistics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="statistics-container">
      <header className="stats-header">
        <button className="back-btn" onClick={() => navigate('/groups')}>
          ← Back
        </button>
        <h1>Statistics</h1>
      </header>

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
          <div className="empty-state">
            <p>No expenses in this time period</p>
          </div>
        ) : (
          <div className="category-list">
            {categoryStats.map((cat) => (
              <div key={cat.category} className="category-item">
                <div className="category-info">
                  <span
                    className="category-icon"
                    dangerouslySetInnerHTML={{ __html: getCategoryIcon(cat.category) }}
                  />
                  <span className="category-name">{getCategoryName(cat.category)}</span>
                </div>
                <div className="category-stats">
                  <span className="category-amount">{formatCurrency(cat.total)}</span>
                  <span className="category-count">{cat.count} expense{cat.count !== 1 ? 's' : ''}</span>
                </div>
                <div className="category-bar">
                  <div
                    className="category-bar-fill"
                    style={{ width: `${cat.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Group Breakdown */}
      <section className="stats-section">
        <h2>Spending by Group</h2>
        {groupStats.length === 0 ? (
          <div className="empty-state">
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
          <div className="empty-state">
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
  );
};

export default Statistics;

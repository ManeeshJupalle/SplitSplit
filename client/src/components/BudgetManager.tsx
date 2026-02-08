import { useState, useEffect } from 'react';
import { budgetAPI, Budget, CreateBudgetData } from '../utils/api';
import './BudgetManager.css';

interface BudgetManagerProps {
  groupId: number;
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  { value: '', label: 'Overall Budget (All Categories)' },
  { value: 'food', label: 'Food & Dining' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'transport', label: 'Transportation' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'rent', label: 'Rent & Housing' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
];

export default function BudgetManager({ groupId, isOpen, onClose }: BudgetManagerProps) {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState<CreateBudgetData>({
    category: '',
    budgetAmount: 0,
    period: 'monthly',
    alertThreshold: 80,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchBudgets();
    }
  }, [isOpen, groupId]);

  const fetchBudgets = async () => {
    setLoading(true);
    try {
      const { budgets: data } = await budgetAPI.getGroupBudgets(groupId);
      setBudgets(data);
    } catch (err) {
      console.error('Failed to fetch budgets:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.budgetAmount <= 0) {
      setError('Budget amount must be greater than 0');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await budgetAPI.createBudget(groupId, {
        ...formData,
        category: formData.category || undefined,
      });
      setShowAddForm(false);
      setFormData({ category: '', budgetAmount: 0, period: 'monthly', alertThreshold: 80 });
      fetchBudgets();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create budget');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (budgetId: number) => {
    if (!confirm('Are you sure you want to delete this budget?')) return;

    try {
      await budgetAPI.deleteBudget(budgetId);
      fetchBudgets();
    } catch (err) {
      console.error('Failed to delete budget:', err);
    }
  };

  const getProgressColor = (percentUsed: number) => {
    if (percentUsed >= 100) return '#ef4444';
    if (percentUsed >= 80) return '#f59e0b';
    return '#22c55e';
  };

  if (!isOpen) return null;

  return (
    <div className="budget-overlay" onClick={onClose}>
      <div className="budget-modal" onClick={e => e.stopPropagation()}>
        <div className="budget-header">
          <h2>Budget Manager</h2>
          <button className="budget-close" onClick={onClose}>&times;</button>
        </div>

        <div className="budget-content">
          {loading ? (
            <div className="budget-loading">Loading budgets...</div>
          ) : (
            <>
              {/* Budget List */}
              <div className="budget-list">
                {budgets.length === 0 ? (
                  <div className="budget-empty">
                    <p>No budgets set for this group</p>
                    <span>Create a budget to track spending limits</span>
                  </div>
                ) : (
                  budgets.map(budget => (
                    <div key={budget.id} className={`budget-card ${budget.isOverBudget ? 'over-budget' : budget.isNearLimit ? 'near-limit' : ''}`}>
                      <div className="budget-card-header">
                        <h3>{budget.category || 'Overall Budget'}</h3>
                        <span className="budget-period">{budget.period}</span>
                      </div>

                      <div className="budget-amounts">
                        <div className="budget-spent">
                          <span className="label">Spent</span>
                          <span className="value">${budget.spent?.toFixed(2) || '0.00'}</span>
                        </div>
                        <div className="budget-limit">
                          <span className="label">Budget</span>
                          <span className="value">${Number(budget.budgetAmount).toFixed(2)}</span>
                        </div>
                        <div className="budget-remaining">
                          <span className="label">Remaining</span>
                          <span className="value" style={{ color: getProgressColor(budget.percentUsed || 0) }}>
                            ${budget.remaining?.toFixed(2) || '0.00'}
                          </span>
                        </div>
                      </div>

                      <div className="budget-progress">
                        <div className="progress-bar">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${Math.min(100, budget.percentUsed || 0)}%`,
                              backgroundColor: getProgressColor(budget.percentUsed || 0)
                            }}
                          />
                        </div>
                        <span className="progress-text">{budget.percentUsed || 0}% used</span>
                      </div>

                      {budget.isOverBudget && (
                        <div className="budget-alert over">
                          Over budget by ${((budget.spent || 0) - Number(budget.budgetAmount)).toFixed(2)}
                        </div>
                      )}
                      {budget.isNearLimit && !budget.isOverBudget && (
                        <div className="budget-alert warning">
                          Approaching budget limit
                        </div>
                      )}

                      <button className="btn-delete-budget" onClick={() => handleDelete(budget.id)}>
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Budget Form */}
              {showAddForm ? (
                <form className="budget-form" onSubmit={handleSubmit}>
                  <h3>Create New Budget</h3>

                  {error && <div className="form-error">{error}</div>}

                  <div className="form-group">
                    <label>Category</label>
                    <select
                      value={formData.category}
                      onChange={e => setFormData({ ...formData, category: e.target.value })}
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat.value} value={cat.value}>{cat.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Budget Amount ($)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.budgetAmount}
                      onChange={e => setFormData({ ...formData, budgetAmount: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Period</label>
                    <select
                      value={formData.period}
                      onChange={e => setFormData({ ...formData, period: e.target.value as any })}
                    >
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Alert Threshold (%)</label>
                    <input
                      type="number"
                      min="50"
                      max="100"
                      value={formData.alertThreshold}
                      onChange={e => setFormData({ ...formData, alertThreshold: parseInt(e.target.value) || 80 })}
                    />
                    <small>Get alerts when spending reaches this percentage</small>
                  </div>

                  <div className="form-actions">
                    <button type="button" className="btn-cancel" onClick={() => setShowAddForm(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn-save" disabled={saving}>
                      {saving ? 'Creating...' : 'Create Budget'}
                    </button>
                  </div>
                </form>
              ) : (
                <button className="btn-add-budget" onClick={() => setShowAddForm(true)}>
                  + Add New Budget
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

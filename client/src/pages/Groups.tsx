import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { groupsAPI, Group } from '../utils/api';
import BottomNavigation from '../components/BottomNavigation';
import './Groups.css';

const Groups: React.FC = () => {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadGroups();
  }, []);

  const loadGroups = async () => {
    try {
      setLoading(true);
      const { groups: fetchedGroups } = await groupsAPI.getAll();
      setGroups(fetchedGroups);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load groups');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);

    try {
      await groupsAPI.create({
        name: newGroupName,
        description: newGroupDescription || undefined,
      });

      setNewGroupName('');
      setNewGroupDescription('');
      setShowCreateModal(false);
      loadGroups(); // Refresh the list
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to create group');
    } finally {
      setCreating(false);
    }
  };

  // Calculate overall balance
  const overallBalance = groups.reduce((sum, group) => sum + (group.yourBalance || 0), 0);

  const formatOverallBalance = (balance: number) => {
    const sign = balance >= 0 ? '+' : '-';
    return `${sign}$${Math.abs(balance).toFixed(2)}`;
  };

  const formatGroupBalance = (balance: number) => {
    const sign = balance >= 0 ? '+' : '-';
    return `${sign}$${Math.abs(balance).toFixed(2)}`;
  };

  // SVG Icon Components for Groups
  const HomeIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
      <polyline points="9 22 9 12 15 12 15 22"></polyline>
    </svg>
  );

  const TripIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
      <line x1="12" y1="22.08" x2="12" y2="12"></line>
    </svg>
  );

  const FoodIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <path d="M12 6v6l4 2"></path>
    </svg>
  );

  const PartyIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <path d="M8 14s1.5 2 4 2 4-2 4-2"></path>
      <line x1="9" y1="9" x2="9.01" y2="9"></line>
      <line x1="15" y1="9" x2="15.01" y2="9"></line>
    </svg>
  );

  const DefaultGroupIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
      <circle cx="9" cy="7" r="4"></circle>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
    </svg>
  );

  // Icon mapping for different group types
  const getGroupIcon = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('ski') || lowerName.includes('trip') || lowerName.includes('vacation')) {
      return <TripIcon />;
    } else if (lowerName.includes('room') || lowerName.includes('apartment') || lowerName.includes('house')) {
      return <HomeIcon />;
    } else if (lowerName.includes('dinner') || lowerName.includes('lunch') || lowerName.includes('food')) {
      return <FoodIcon />;
    } else if (lowerName.includes('party') || lowerName.includes('event')) {
      return <PartyIcon />;
    } else {
      return <DefaultGroupIcon />;
    }
  };

  return (
    <div className="groups-page page-with-bottom-nav">
      <header className="groups-header">
        <h1>Groups</h1>
      </header>

      <div className="groups-container">
        {error && <div className="error-message">{error}</div>}

        {/* Overall Balance Card - Always show if we have data */}
        {!loading && (
          <div className="overall-balance-card">
            <p className="overall-label">Overall, you are {overallBalance >= 0 ? 'owed' : 'owing'}</p>
            <p className={`overall-amount ${overallBalance >= 0 ? 'positive' : 'negative'}`}>
              {formatOverallBalance(overallBalance)}
            </p>
          </div>
        )}

        {/* Non-Group Expenses Card */}
        <div
          className="non-group-expenses-card"
          onClick={() => navigate('/friends')}
        >
          <div className="non-group-icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </div>
          <div className="non-group-content">
            <h3>Non-Group Expenses</h3>
            <p>Individual splits with friends</p>
          </div>
          <div className="non-group-arrow">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </div>
        </div>

        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading groups...</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#d1d1d6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
            </div>
            <h2>No groups yet</h2>
            <p>Create a group to start splitting expenses!</p>
          </div>
        ) : (
          <div className="groups-list">
            {groups.map((group) => (
              <div
                key={group.id}
                className="group-card"
                onClick={() => navigate(`/groups/${group.id}`)}
              >
                <div className="group-icon">
                  {getGroupIcon(group.name)}
                </div>
                <div className="group-name">
                  <h3>{group.name}</h3>
                </div>
                <div className={`group-balance ${group.yourBalance >= 0 ? 'positive' : 'negative'}`}>
                  {formatGroupBalance(group.yourBalance)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Group Button - At the bottom */}
        <button onClick={() => setShowCreateModal(true)} className="btn-create-group btn-create-group-bottom">
          + Create Group
        </button>
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Create New Group</h2>
            <form onSubmit={handleCreateGroup}>
              <div className="form-group">
                <label htmlFor="groupName">Group Name</label>
                <input
                  type="text"
                  id="groupName"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g., Apartment Roommates"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={creating}
                />
              </div>

              <div className="form-group">
                <label htmlFor="groupDescription">Description (Optional)</label>
                <input
                  type="text"
                  id="groupDescription"
                  value={newGroupDescription}
                  onChange={(e) => setNewGroupDescription(e.target.value)}
                  placeholder="e.g., Shared apartment expenses"
                  maxLength={255}
                  disabled={creating}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-secondary"
                  disabled={creating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BottomNavigation />
    </div>
  );
};

export default Groups;

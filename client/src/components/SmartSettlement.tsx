import React, { useState, useEffect } from 'react';
import { simplifyDebtsAPI, SimplifiedTransaction } from '../utils/api';
import { useToast } from '../contexts/ToastContext';
import './SmartSettlement.css';

interface SmartSettlementProps {
  groupId: number;
  isOpen: boolean;
  onClose: () => void;
  onSettlementComplete: () => void;
}

const SmartSettlement: React.FC<SmartSettlementProps> = ({
  groupId,
  isOpen,
  onClose,
  onSettlementComplete
}) => {
  const { success, error: toastError } = useToast();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<SimplifiedTransaction[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<SimplifiedTransaction | null>(null);
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchSimplifiedDebts();
    }
  }, [isOpen, groupId]);

  const fetchSimplifiedDebts = async () => {
    setLoading(true);
    try {
      const result = await simplifyDebtsAPI.getSimplifiedDebts(groupId);
      setTransactions(result.simplifiedTransactions);
    } catch (err) {
      console.error('Error loading simplified debts:', err);
      toastError('Failed to load settlement suggestions');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTransaction = (tx: SimplifiedTransaction) => {
    setSelectedTransaction(tx);
    setShowPaymentOptions(true);
    setPaymentNote('');
    setPaymentMethod('');
  };

  const handlePaymentLinkClick = (method: string, link: string) => {
    setPaymentMethod(method);
    // Open payment link
    window.open(link, '_blank');
  };

  const handleCopyMessage = (message: string) => {
    navigator.clipboard.writeText(message);
    success('Message copied to clipboard');
  };

  const handleRecordPayment = async () => {
    if (!selectedTransaction) return;

    setRecordingPayment(true);
    try {
      await simplifyDebtsAPI.createSettlement(groupId, {
        payeeId: selectedTransaction.to.userId,
        amount: selectedTransaction.amount,
        note: paymentNote || undefined,
        paymentMethod: paymentMethod || undefined,
      });

      success('Payment recorded successfully');
      setShowPaymentOptions(false);
      setSelectedTransaction(null);
      onSettlementComplete();
      fetchSimplifiedDebts();
    } catch (err: any) {
      toastError(err.response?.data?.error || 'Failed to record payment');
    } finally {
      setRecordingPayment(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="smart-settlement-overlay" onClick={onClose}>
      <div className="smart-settlement-modal" onClick={e => e.stopPropagation()}>
        <div className="smart-settlement-header">
          <div className="header-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <div>
            <h2>Smart Settlements</h2>
            <p>Minimize payments with optimized transactions</p>
          </div>
          <button className="btn-close" onClick={onClose}>×</button>
        </div>

        <div className="smart-settlement-body">
          {loading ? (
            <div className="loading-state">
              <div className="spinner"></div>
              <p>Calculating optimal settlements...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="settled-state">
              <div className="settled-icon">✨</div>
              <h3>All Settled Up!</h3>
              <p>Everyone in this group is square. No payments needed.</p>
            </div>
          ) : (
            <>
              <div className="transactions-summary">
                <span className="summary-badge">
                  {transactions.length} payment{transactions.length !== 1 ? 's' : ''} needed
                </span>
              </div>

              <div className="transactions-list">
                {transactions.map((tx, idx) => (
                  <div
                    key={idx}
                    className={`transaction-card ${selectedTransaction === tx ? 'selected' : ''}`}
                    onClick={() => handleSelectTransaction(tx)}
                  >
                    <div className="transaction-flow">
                      <div className="person from">
                        <div className="avatar">{tx.from.name.charAt(0)}</div>
                        <span className="name">{tx.from.name}</span>
                      </div>
                      <div className="arrow-container">
                        <div className="arrow-line"></div>
                        <svg className="arrow-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M5 12h14M12 5l7 7-7 7"/>
                        </svg>
                      </div>
                      <div className="person to">
                        <div className="avatar">{tx.to.name.charAt(0)}</div>
                        <span className="name">{tx.to.name}</span>
                      </div>
                    </div>
                    <div className="transaction-amount">
                      ${tx.amount.toFixed(2)}
                    </div>
                    <button className="btn-pay" onClick={(e) => { e.stopPropagation(); handleSelectTransaction(tx); }}>
                      Pay Now
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Payment Options Modal */}
        {showPaymentOptions && selectedTransaction && (
          <div className="payment-options-overlay" onClick={() => setShowPaymentOptions(false)}>
            <div className="payment-options-modal" onClick={e => e.stopPropagation()}>
              <div className="payment-header">
                <h3>Pay {selectedTransaction.to.name}</h3>
                <div className="payment-amount">${selectedTransaction.amount.toFixed(2)}</div>
              </div>

              <div className="payment-methods">
                <p className="methods-label">Choose payment method:</p>

                {selectedTransaction.paymentLinks?.venmo && (
                  <button
                    className="payment-method-btn venmo"
                    onClick={() => handlePaymentLinkClick('venmo', selectedTransaction.paymentLinks!.venmo!)}
                  >
                    <span className="method-icon">💸</span>
                    <span className="method-name">Venmo</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                      <polyline points="15 3 21 3 21 9"/>
                      <line x1="10" y1="14" x2="21" y2="3"/>
                    </svg>
                  </button>
                )}

                {selectedTransaction.paymentLinks?.paypal && (
                  <button
                    className="payment-method-btn paypal"
                    onClick={() => handlePaymentLinkClick('paypal', selectedTransaction.paymentLinks!.paypal!)}
                  >
                    <span className="method-icon">🅿️</span>
                    <span className="method-name">PayPal</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                      <polyline points="15 3 21 3 21 9"/>
                      <line x1="10" y1="14" x2="21" y2="3"/>
                    </svg>
                  </button>
                )}

                {selectedTransaction.paymentLinks?.upi && (
                  <button
                    className="payment-method-btn upi"
                    onClick={() => handlePaymentLinkClick('upi', selectedTransaction.paymentLinks!.upi!)}
                  >
                    <span className="method-icon">🇮🇳</span>
                    <span className="method-name">UPI</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                      <polyline points="15 3 21 3 21 9"/>
                      <line x1="10" y1="14" x2="21" y2="3"/>
                    </svg>
                  </button>
                )}

                <button
                  className="payment-method-btn cash"
                  onClick={() => setPaymentMethod('cash')}
                >
                  <span className="method-icon">💵</span>
                  <span className="method-name">Cash / Other</span>
                </button>

                {selectedTransaction.paymentLinks?.message && (
                  <button
                    className="payment-method-btn message"
                    onClick={() => handleCopyMessage(selectedTransaction.paymentLinks!.message!)}
                  >
                    <span className="method-icon">📋</span>
                    <span className="method-name">Copy Message</span>
                  </button>
                )}
              </div>

              <div className="payment-note-section">
                <label>Add a note (optional)</label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={e => setPaymentNote(e.target.value)}
                  placeholder="e.g., Paid via Venmo"
                />
              </div>

              <div className="payment-actions">
                <button
                  className="btn-secondary"
                  onClick={() => setShowPaymentOptions(false)}
                  disabled={recordingPayment}
                >
                  Cancel
                </button>
                <button
                  className="btn-primary"
                  onClick={handleRecordPayment}
                  disabled={recordingPayment}
                >
                  {recordingPayment ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SmartSettlement;


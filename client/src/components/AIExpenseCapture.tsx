import React, { useState, useRef, useEffect } from 'react';
import { aiAPI, AIParsedExpense } from '../utils/api';
import './AIExpenseCapture.css';

interface AIExpenseCaptureProps {
  groupId: number;
  onExpenseParsed: (expense: AIParsedExpense, members: Array<{ id: number; name: string }>) => void;
  onClose: () => void;
}

const AIExpenseCapture: React.FC<AIExpenseCaptureProps> = ({ groupId, onExpenseParsed, onClose }) => {
  const [text, setText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState('');
  const [parsedResult, setParsedResult] = useState<AIParsedExpense | null>(null);
  const [members, setMembers] = useState<Array<{ id: number; name: string }>>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Focus input on mount
    inputRef.current?.focus();

    // Initialize speech recognition if available
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => result[0].transcript)
          .join('');
        setText(transcript);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setError('Microphone access denied. Please enable it in browser settings.');
        }
      };
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setError('Speech recognition not supported in this browser');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setText('');
      setError('');
      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  const handleParse = async () => {
    if (!text.trim()) {
      setError('Please enter an expense description');
      return;
    }

    setIsParsing(true);
    setError('');
    setParsedResult(null);

    try {
      const result = await aiAPI.parseExpenseText(text, groupId);
      setParsedResult(result.expense);
      setMembers(result.members);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to parse expense');
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirm = () => {
    if (parsedResult) {
      onExpenseParsed(parsedResult, members);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleParse();
    }
  };

  const examplePrompts = [
    "Dinner $45 yesterday, I paid, split equally",
    "Uber to airport $32, split with Alice and Bob",
    "Groceries $86.50 last Friday, Sarah paid, exclude Mike",
    "Netflix subscription $15.99 monthly, split 3 ways"
  ];

  return (
    <div className="ai-capture-overlay" onClick={onClose}>
      <div className="ai-capture-modal" onClick={e => e.stopPropagation()}>
        <div className="ai-capture-header">
          <div className="ai-capture-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="22"/>
            </svg>
          </div>
          <div>
            <h2>AI Expense Capture</h2>
            <p>Describe your expense naturally</p>
          </div>
          <button className="btn-close" onClick={onClose}>×</button>
        </div>

        <div className="ai-capture-body">
          {!parsedResult ? (
            <>
              <div className="input-section">
                <div className="textarea-wrapper">
                  <textarea
                    ref={inputRef}
                    value={text}
                    onChange={e => setText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="e.g., Dinner $45 yesterday, I paid, split equally minus Bob"
                    rows={3}
                    disabled={isParsing || isListening}
                  />
                  <button
                    className={`btn-voice ${isListening ? 'listening' : ''}`}
                    onClick={toggleListening}
                    disabled={isParsing}
                    title={isListening ? 'Stop listening' : 'Start voice input'}
                  >
                    {isListening ? (
                      <div className="voice-waves">
                        <span></span><span></span><span></span>
                      </div>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                        <line x1="12" y1="19" x2="12" y2="22"/>
                      </svg>
                    )}
                  </button>
                </div>
                {isListening && (
                  <div className="listening-indicator">
                    <span className="pulse"></span>
                    Listening... speak now
                  </div>
                )}
              </div>

              {error && <div className="error-message">{error}</div>}

              <div className="examples-section">
                <p className="examples-label">Try saying:</p>
                <div className="examples-list">
                  {examplePrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      className="example-chip"
                      onClick={() => setText(prompt)}
                      disabled={isParsing}
                    >
                      "{prompt}"
                    </button>
                  ))}
                </div>
              </div>

              <div className="ai-capture-actions">
                <button className="btn-secondary" onClick={onClose} disabled={isParsing}>
                  Cancel
                </button>
                <button
                  className="btn-primary"
                  onClick={handleParse}
                  disabled={isParsing || !text.trim()}
                >
                  {isParsing ? (
                    <>
                      <span className="spinner-small"></span>
                      Parsing...
                    </>
                  ) : (
                    <>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                      </svg>
                      Parse with AI
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="parsed-result">
                <div className="confidence-badge" style={{
                  backgroundColor: parsedResult.confidence > 0.8 ? '#10b981' :
                    parsedResult.confidence > 0.5 ? '#f59e0b' : '#ef4444'
                }}>
                  {Math.round(parsedResult.confidence * 100)}% confident
                </div>

                <div className="parsed-fields">
                  <div className="parsed-field">
                    <label>Description</label>
                    <span>{parsedResult.description}</span>
                  </div>
                  <div className="parsed-field">
                    <label>Amount</label>
                    <span className="amount">${parsedResult.amount.toFixed(2)}</span>
                  </div>
                  <div className="parsed-field">
                    <label>Category</label>
                    <span className="category-chip">{parsedResult.category}</span>
                  </div>
                  <div className="parsed-field">
                    <label>Date</label>
                    <span>{new Date(parsedResult.date).toLocaleDateString()}</span>
                  </div>
                  <div className="parsed-field">
                    <label>Paid By</label>
                    <span>{parsedResult.paidBy || 'You'}</span>
                  </div>
                  <div className="parsed-field">
                    <label>Split</label>
                    <span>
                      {parsedResult.splitType === 'equal' && 'Split equally'}
                      {parsedResult.splitType === 'exclude' && (
                        <>Split equally, excluding {parsedResult.splitDetails.excludeMembers?.join(', ')}</>
                      )}
                      {parsedResult.splitType === 'custom' && 'Custom split'}
                    </span>
                  </div>
                </div>

                {parsedResult.suggestions && parsedResult.suggestions.length > 0 && (
                  <div className="suggestions">
                    <p className="suggestions-label">Suggestions:</p>
                    <ul>
                      {parsedResult.suggestions.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="ai-capture-actions">
                <button className="btn-secondary" onClick={() => setParsedResult(null)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                    <path d="M3 3v5h5"/>
                  </svg>
                  Try Again
                </button>
                <button className="btn-primary" onClick={handleConfirm}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  Use This
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AIExpenseCapture;


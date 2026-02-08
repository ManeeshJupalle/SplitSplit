import { useState, useEffect } from 'react';
import './InstallPrompt.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showOfflineAlert, setShowOfflineAlert] = useState(false);

  useEffect(() => {
    // Listen for the beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      // Check if user has dismissed before
      const dismissed = localStorage.getItem('pwa-install-dismissed');
      if (!dismissed) {
        setTimeout(() => setShowPrompt(true), 3000); // Show after 3 seconds
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Listen for online/offline events
    const handleOnline = () => {
      setIsOnline(true);
      setShowOfflineAlert(false);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setShowOfflineAlert(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      console.log('User accepted the install prompt');
    }

    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem('pwa-install-dismissed', 'true');
  };

  const handleDismissOffline = () => {
    setShowOfflineAlert(false);
  };

  return (
    <>
      {/* Install Prompt */}
      {showPrompt && (
        <div className="install-prompt">
          <div className="install-prompt-content">
            <div className="install-icon">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                <rect width="40" height="40" rx="8" fill="#6366f1"/>
                <path d="M20 10V26M20 26L14 20M20 26L26 20" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                <path d="M10 28H30" stroke="white" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <div className="install-text">
              <h4>Install SplitVerse</h4>
              <p>Add to home screen for quick access and offline use</p>
            </div>
            <div className="install-buttons">
              <button onClick={handleInstall} className="install-btn">Install</button>
              <button onClick={handleDismiss} className="dismiss-btn">Not now</button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Alert */}
      {showOfflineAlert && (
        <div className="offline-alert">
          <div className="offline-content">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18Z" stroke="currentColor" strokeWidth="2"/>
              <path d="M4 4L16 16" stroke="currentColor" strokeWidth="2"/>
            </svg>
            <span>You're offline. Some features may be unavailable.</span>
            <button onClick={handleDismissOffline}>&times;</button>
          </div>
        </div>
      )}

      {/* Online Status Indicator */}
      {!isOnline && (
        <div className="offline-indicator">
          Offline
        </div>
      )}
    </>
  );
}

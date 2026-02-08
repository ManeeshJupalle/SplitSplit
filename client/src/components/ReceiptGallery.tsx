import { useState, useEffect } from 'react';
import { attachmentsAPI, GalleryAttachment } from '../utils/api';
import './ReceiptGallery.css';

interface ReceiptGalleryProps {
  groupId: number;
  isOpen: boolean;
  onClose: () => void;
}

export default function ReceiptGallery({ groupId, isOpen, onClose }: ReceiptGalleryProps) {
  const [attachments, setAttachments] = useState<GalleryAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<GalleryAttachment | null>(null);
  const [filter, setFilter] = useState<'all' | 'images' | 'documents'>('all');
  const [imageUrls, setImageUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    if (isOpen) {
      fetchAttachments();
    }
  }, [isOpen, groupId]);

  // Cleanup blob URLs when component unmounts or attachments change
  useEffect(() => {
    return () => {
      Object.values(imageUrls).forEach(url => {
        window.URL.revokeObjectURL(url);
      });
    };
  }, [imageUrls]);

  const fetchAttachments = async () => {
    setLoading(true);
    try {
      const { attachments: data } = await attachmentsAPI.getGroupAttachments(groupId);
      setAttachments(data);

      // Load blob URLs for all images
      const urls: Record<number, string> = {};
      const token = localStorage.getItem('token');

      for (const attachment of data) {
        if (isImage(attachment.fileType)) {
          try {
            const url = attachmentsAPI.getAttachmentUrl(attachment.id);
            const response = await fetch(url, {
              headers: { Authorization: `Bearer ${token}` }
            });
            const blob = await response.blob();
            urls[attachment.id] = window.URL.createObjectURL(blob);
          } catch (error) {
            console.error(`Failed to load image ${attachment.id}:`, error);
          }
        }
      }

      setImageUrls(urls);
    } catch (error) {
      console.error('Failed to fetch attachments:', error);
    } finally {
      setLoading(false);
    }
  };

  const isImage = (fileType: string) => fileType.startsWith('image/');
  const isPDF = (fileType: string) => fileType === 'application/pdf';

  const filteredAttachments = attachments.filter(att => {
    if (filter === 'images') return isImage(att.fileType);
    if (filter === 'documents') return !isImage(att.fileType);
    return true;
  });

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const handleDownload = (attachment: GalleryAttachment) => {
    const url = attachmentsAPI.getAttachmentUrl(attachment.id);
    const token = localStorage.getItem('token');

    // Create a temporary link with auth header
    fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(response => response.blob())
      .then(blob => {
        const downloadUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = attachment.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(downloadUrl);
      });
  };

  if (!isOpen) return null;

  return (
    <div className="gallery-overlay" onClick={onClose}>
      <div className="gallery-modal" onClick={e => e.stopPropagation()}>
        <div className="gallery-header">
          <h2>Receipt Gallery</h2>
          <div className="gallery-filters">
            <button
              className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({attachments.length})
            </button>
            <button
              className={`filter-btn ${filter === 'images' ? 'active' : ''}`}
              onClick={() => setFilter('images')}
            >
              Images ({attachments.filter(a => isImage(a.fileType)).length})
            </button>
            <button
              className={`filter-btn ${filter === 'documents' ? 'active' : ''}`}
              onClick={() => setFilter('documents')}
            >
              Documents ({attachments.filter(a => !isImage(a.fileType)).length})
            </button>
          </div>
          <button className="gallery-close" onClick={onClose}>&times;</button>
        </div>

        <div className="gallery-content">
          {loading ? (
            <div className="gallery-loading">Loading attachments...</div>
          ) : filteredAttachments.length === 0 ? (
            <div className="gallery-empty">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <rect x="8" y="12" width="48" height="40" rx="4" stroke="#d1d5db" strokeWidth="2"/>
                <path d="M8 40l12-12 8 8 16-16 12 12" stroke="#d1d5db" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="24" cy="24" r="4" stroke="#d1d5db" strokeWidth="2"/>
              </svg>
              <p>No receipts or attachments yet</p>
              <span>Attachments added to expenses will appear here</span>
            </div>
          ) : (
            <div className="gallery-grid">
              {filteredAttachments.map(attachment => (
                <div
                  key={attachment.id}
                  className="gallery-item"
                  onClick={() => setSelectedAttachment(attachment)}
                >
                  <div className="gallery-thumbnail">
                    {isImage(attachment.fileType) ? (
                      <img
                        src={imageUrls[attachment.id] || ''}
                        alt={attachment.fileName}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : isPDF(attachment.fileType) ? (
                      <div className="file-icon pdf">
                        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                          <path d="M6 4h12l8 8v16a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z" fill="#dc2626" stroke="#dc2626" strokeWidth="2"/>
                          <path d="M18 4v8h8" fill="white"/>
                          <text x="8" y="24" fill="white" fontSize="8" fontWeight="bold">PDF</text>
                        </svg>
                      </div>
                    ) : (
                      <div className="file-icon generic">
                        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                          <path d="M6 4h12l8 8v16a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z" fill="#6b7280" stroke="#6b7280" strokeWidth="2"/>
                          <path d="M18 4v8h8" fill="white"/>
                        </svg>
                      </div>
                    )}
                  </div>
                  <div className="gallery-item-info">
                    <div className="item-filename" title={attachment.fileName}>
                      {attachment.fileName}
                    </div>
                    {attachment.expense && (
                      <div className="item-expense">
                        {attachment.expense.description}
                      </div>
                    )}
                    <div className="item-meta">
                      <span>{formatDate(attachment.createdAt)}</span>
                      <span>{formatFileSize(attachment.fileSize)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lightbox for selected attachment */}
        {selectedAttachment && (
          <div className="lightbox" onClick={() => setSelectedAttachment(null)}>
            <div className="lightbox-content" onClick={e => e.stopPropagation()}>
              <button className="lightbox-close" onClick={() => setSelectedAttachment(null)}>
                &times;
              </button>

              <div className="lightbox-preview">
                {isImage(selectedAttachment.fileType) ? (
                  <img
                    src={imageUrls[selectedAttachment.id] || ''}
                    alt={selectedAttachment.fileName}
                  />
                ) : (
                  <div className="lightbox-file-preview">
                    <div className="file-icon-large">
                      <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                        <path d="M12 8h24l16 16v32a4 4 0 01-4 4H12a4 4 0 01-4-4V12a4 4 0 014-4z" fill={isPDF(selectedAttachment.fileType) ? '#dc2626' : '#6b7280'}/>
                        <path d="M36 8v16h16" fill="white"/>
                      </svg>
                    </div>
                    <p>{selectedAttachment.fileName}</p>
                  </div>
                )}
              </div>

              <div className="lightbox-info">
                <h3>{selectedAttachment.fileName}</h3>
                {selectedAttachment.expense && (
                  <div className="lightbox-expense-info">
                    <strong>Expense:</strong> {selectedAttachment.expense.description}
                    <br />
                    <strong>Amount:</strong> ${selectedAttachment.expense.amount.toFixed(2)}
                    <br />
                    <strong>Date:</strong> {formatDate(selectedAttachment.expense.expenseDate)}
                  </div>
                )}
                <div className="lightbox-meta">
                  <span>Uploaded by: {selectedAttachment.uploader?.name}</span>
                  <span>Size: {formatFileSize(selectedAttachment.fileSize)}</span>
                  <span>Uploaded: {formatDate(selectedAttachment.createdAt)}</span>
                </div>
                <button
                  className="download-btn"
                  onClick={() => handleDownload(selectedAttachment)}
                >
                  Download
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

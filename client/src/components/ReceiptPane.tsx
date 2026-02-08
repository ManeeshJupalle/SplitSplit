import { useState, useRef } from 'react'
import axios from 'axios'
import { ReceiptData, ReceiptItem, PersonAssignment } from '../App'
import './ReceiptPane.css'

interface ReceiptPaneProps {
  receiptData: ReceiptData | null
  assignments: PersonAssignment
  onReceiptParsed: (data: ReceiptData) => void
  onUpdateItem: (index: number, updatedItem: ReceiptItem) => void
  isProcessing: boolean
  setIsProcessing: (value: boolean) => void
}

export default function ReceiptPane({
  receiptData,
  assignments,
  onReceiptParsed,
  onUpdateItem,
  isProcessing,
  setIsProcessing
}: ReceiptPaneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragActive, setDragActive] = useState(false)

  const handleFileUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file')
      return
    }

    setIsProcessing(true)
    const formData = new FormData()
    formData.append('image', file)

    try {
      const response = await axios.post('/api/parse-receipt', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      onReceiptParsed(response.data)
    } catch (error: any) {
      console.error('Error parsing receipt:', error)

      // Get detailed error message
      let errorMessage = 'Failed to parse receipt'
      if (error.response?.data?.details) {
        errorMessage = error.response.data.details
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error
      } else if (error.message) {
        errorMessage = error.message
      }

      console.error('Detailed error:', errorMessage)
      alert(`Error: ${errorMessage}\n\nPlease check the server console for more details.`)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFileUpload(file)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(true)
  }

  const handleDragLeave = () => {
    setDragActive(false)
  }

  const getItemAssignees = (itemIndex: number): string[] => {
    return Object.entries(assignments)
      .filter(([_, itemIds]) => itemIds.includes(itemIndex))
      .map(([person]) => person)
  }

  const handleNameChange = (index: number, newName: string) => {
    if (!receiptData) return
    onUpdateItem(index, { ...receiptData.items[index], name: newName })
  }

  const handlePriceChange = (index: number, newPriceStr: string) => {
    if (!receiptData) return
    // Allow empty string for typing, but don't update if invalid
    const price = parseFloat(newPriceStr)
    if (!isNaN(price)) {
      onUpdateItem(index, { ...receiptData.items[index], price })
    }
  }

  if (!receiptData) {
    return (
      <div className="receipt-pane">
        <div 
          className={`upload-area ${dragActive ? 'drag-active' : ''}`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !isProcessing && fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleFileUpload(file)
            }}
            style={{ display: 'none' }}
          />
          {isProcessing ? (
            <div className="upload-content">
              <div className="spinner"></div>
              <p>Processing receipt...</p>
            </div>
          ) : (
            <div className="upload-content">
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              <h2>Upload Receipt</h2>
              <p>Drag and drop an image or click to browse</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="receipt-pane">
      <div className="receipt-header">
        <h2>Receipt Items</h2>
        <button 
          className="upload-new-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={isProcessing}
        >
          Upload New
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) handleFileUpload(file)
          }}
          style={{ display: 'none' }}
        />
      </div>
      <div className="receipt-items">
        {receiptData.items.map((item: ReceiptItem, index: number) => {
          const assignees = getItemAssignees(index)
          return (
            <div 
              key={index} 
              className={`receipt-item ${assignees.length > 0 ? 'assigned' : ''}`}
            >
              <div className="item-info">
                <input
                  className="item-name-input"
                  value={item.name}
                  onChange={(e) => handleNameChange(index, e.target.value)}
                  placeholder="Item name"
                />
                <input
                  className="item-price-input"
                  type="number"
                  step="0.01"
                  value={item.price}
                  onChange={(e) => handlePriceChange(index, e.target.value)}
                  placeholder="0.00"
                />
              </div>
              {assignees.length > 0 && (
                <div className="item-assignees">
                  {assignees.map((person, idx) => (
                    <span key={idx} className="assignee-chip">
                      {person}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="receipt-summary">
        <div className="summary-row">
          <span>Subtotal:</span>
          <span>${receiptData.subtotal.toFixed(2)}</span>
        </div>
        <div className="summary-row">
          <span>Tax:</span>
          <span>${receiptData.tax.toFixed(2)}</span>
        </div>
        {receiptData.tip > 0 && (
          <div className="summary-row">
            <span>Tip:</span>
            <span>${receiptData.tip.toFixed(2)}</span>
          </div>
        )}
        <div className="summary-row total">
          <span>Total:</span>
          <span>${receiptData.total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  )
}

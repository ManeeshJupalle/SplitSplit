import { useState, useRef, useEffect } from 'react'
import axios from 'axios'
import { ReceiptData, PersonAssignment } from '../App'
import './ChatPane.css'

interface ChatPaneProps {
  receiptData: ReceiptData | null
  assignments: PersonAssignment
  onCommandProcessed: (assignments: { itemId: number; people: string[] }[]) => void
  isProcessing: boolean
  setIsProcessing: (value: boolean) => void
}

interface Message {
  type: 'user' | 'assistant'
  content: string
}

export default function ChatPane({
  receiptData,
  assignments,
  onCommandProcessed,
  isProcessing,
  setIsProcessing
}: ChatPaneProps) {
  const [messages, setMessages] = useState<Message[]>([
    { type: 'assistant', content: 'Hi! Upload a receipt to get started, then tell me who had what!' }
  ])
  const [input, setInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Focus input when processing is done
  useEffect(() => {
    if (!isProcessing && receiptData) {
      inputRef.current?.focus()
    }
  }, [isProcessing, receiptData])

  const calculatePersonTotals = () => {
    if (!receiptData) return {}

    const personTotals: { [key: string]: { items: number; tax: number; tip: number; total: number } } = {}
    
    // Initialize person totals for everyone in assignments
    Object.keys(assignments).forEach(person => {
      personTotals[person] = { items: 0, tax: 0, tip: 0, total: 0 }
    })

    // Iterate through all items to handle splitting correctly
    receiptData.items.forEach((item, itemIndex) => {
      // Find all people assigned to this item
      const assignees = Object.entries(assignments)
        .filter(([_, itemIds]) => itemIds.includes(itemIndex))
        .map(([person]) => person)

      if (assignees.length > 0) {
        const splitPrice = item.price / assignees.length
        assignees.forEach(person => {
          if (!personTotals[person]) {
             personTotals[person] = { items: 0, tax: 0, tip: 0, total: 0 }
          }
          personTotals[person].items += splitPrice
        })
      }
    })

    // Calculate proportional tax and tip
    const totalAssignedItemsCost = Object.values(personTotals).reduce((sum, p) => sum + p.items, 0)
    
    // Avoid division by zero
    if (totalAssignedItemsCost > 0) {
      Object.keys(personTotals).forEach(person => {
        // Use the ratio of their items to the TOTAL ASSIGNED items (not receipt subtotal, to avoid "unassigned" items skewing things? 
        // Or should unassigned items be ignored?
        // Usually, tax/tip should be distributed based on the share of what you are paying for.
        // So ratio = personItems / totalAssignedItemsCost
        
        // If not all items are assigned, this distributes the FULL tax/tip among the assigned people.
        // This effectively makes assigned people pay for unassigned people's tax/tip share.
        // Alternative: proportion = personItems / receiptData.subtotal
        // Let's use the subtotal to be fair - if items are unassigned, their tax/tip portion remains unassigned visually.
        
        const fairProportion = personTotals[person].items / receiptData.subtotal
        
        personTotals[person].tax = receiptData.tax * fairProportion
        personTotals[person].tip = receiptData.tip * fairProportion
        personTotals[person].total = personTotals[person].items + personTotals[person].tax + personTotals[person].tip
      })
    }

    return personTotals
  }

  const handleSend = async () => {
    if (!input.trim() || !receiptData || isProcessing) return

    const userMessage = input.trim()
    setInput('')
    setMessages(prev => [...prev, { type: 'user', content: userMessage }])
    setIsProcessing(true)

    try {
      const response = await axios.post('/api/process-command', {
        command: userMessage,
        items: receiptData.items,
        currentAssignments: assignments
      })

      const newAssignments = response.data.assignments || []
      onCommandProcessed(newAssignments)

      // Create a friendly response message
      let responseText = 'Got it!'
      if (newAssignments.length > 0) {
        const updates = newAssignments.map((a: { itemId: number; people: string[] }) => {
          const itemName = receiptData.items[a.itemId]?.name || 'item'
          const peopleList = a.people.join(' and ')
          return `${peopleList} ${a.people.length > 1 ? 'shared' : 'had'} the ${itemName}`
        })
        
        // Join nicely
        if (updates.length <= 2) {
          responseText = updates.join(' and ') + '.'
        } else {
          responseText = updates.slice(0, 2).join(', ') + `, and ${updates.length - 2} other updates.`
        }
      } else {
        responseText = "I couldn't find any matching items to assign. Try checking the item names?"
      }

      setMessages(prev => [...prev, {
        type: 'assistant',
        content: responseText
      }])
    } catch (error: any) {
      console.error('Error processing command:', error)

      // Get detailed error message
      let errorMessage = 'Sorry, I had trouble understanding that. Try rephrasing!'
      if (error.response?.data?.details) {
        errorMessage = `Error: ${error.response.data.details}`
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error
      } else if (error.message) {
        errorMessage = `Error: ${error.message}`
      }

      console.error('Detailed error:', errorMessage)

      setMessages(prev => [...prev, {
        type: 'assistant',
        content: errorMessage
      }])
    } finally {
      setIsProcessing(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const personTotals = calculatePersonTotals()
  const hasAssignments = Object.keys(assignments).length > 0

  return (
    <div className="chat-pane">
      <div className="chat-header">
        <h2>Chat Assistant</h2>
      </div>
      <div className="chat-messages">
        {messages.map((msg, idx) => (
          <div key={idx} className={`message ${msg.type}`}>
            <div className="message-content">{msg.content}</div>
          </div>
        ))}
        {isProcessing && (
          <div className="message assistant">
            <div className="message-content">
              <span className="typing-indicator">...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      {hasAssignments && (
        <div className="summary-section">
          <h3>Summary</h3>
          <div className="summary-list">
            {Object.entries(personTotals)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([person, totals]) => (
                <div key={person} className="summary-item">
                  <div className="summary-person">{person}</div>
                  <div className="summary-breakdown">
                    <span>Items: ${totals.items.toFixed(2)}</span>
                    {receiptData && receiptData.tax > 0 && (
                      <span>Tax: ${totals.tax.toFixed(2)}</span>
                    )}
                    {receiptData && receiptData.tip > 0 && (
                      <span>Tip: ${totals.tip.toFixed(2)}</span>
                    )}
                  </div>
                  <div className="summary-total">${totals.total.toFixed(2)}</div>
                </div>
              ))}
          </div>
        </div>
      )}
      <div className="chat-input-container">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={receiptData ? "Type a command like 'Dhruv had the nachos'..." : "Upload a receipt first"}
          disabled={!receiptData || isProcessing}
          className="chat-input"
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || !receiptData || isProcessing}
          className="send-button"
        >
          Send
        </button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import ReceiptPane from './components/ReceiptPane'
import ChatPane from './components/ChatPane'
import './App.css'

export interface ReceiptItem {
  name: string
  price: number
}

export interface ReceiptData {
  items: ReceiptItem[]
  subtotal: number
  tax: number
  tip: number
  total: number
}

export interface PersonAssignment {
  [personName: string]: number[]
}

function App() {
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null)
  const [assignments, setAssignments] = useState<PersonAssignment>({})
  const [isProcessing, setIsProcessing] = useState(false)

  const handleReceiptParsed = (data: ReceiptData) => {
    setReceiptData(data)
    setAssignments({})
  }

  const handleUpdateItem = (index: number, updatedItem: ReceiptItem) => {
    if (!receiptData) return
    
    const newItems = [...receiptData.items]
    newItems[index] = updatedItem
    
    // Recalculate subtotal
    const newSubtotal = newItems.reduce((sum, item) => sum + item.price, 0)
    // Adjust tax and tip proportionally if subtotal changes significantly
    // Or keep them fixed? Let's keep them fixed for now unless user edits them (which isn't in UI yet)
    // Actually, let's just update the subtotal and total
    
    setReceiptData({
      ...receiptData,
      items: newItems,
      subtotal: newSubtotal,
      total: newSubtotal + receiptData.tax + receiptData.tip
    })
  }

  const handleCommandProcessed = (newAssignments: { itemId: number; people: string[] }[]) => {
    const updatedAssignments = { ...assignments }
    
    newAssignments.forEach(({ itemId, people }) => {
      people.forEach(person => {
        // Normalize person name (title case)
        const normalizedPerson = person.charAt(0).toUpperCase() + person.slice(1).toLowerCase()
        
        if (!updatedAssignments[normalizedPerson]) {
          updatedAssignments[normalizedPerson] = []
        }
        if (!updatedAssignments[normalizedPerson].includes(itemId)) {
          updatedAssignments[normalizedPerson].push(itemId)
        }
      })
    })

    setAssignments(updatedAssignments)
  }

  return (
    <div className="app">
      <div className="app-header">
        <div>
          <h1>SplitVerse</h1>
          <p>AI-Powered Bill Splitting</p>
        </div>
      </div>
      <div className="app-content">
        <ReceiptPane 
          receiptData={receiptData}
          assignments={assignments}
          onReceiptParsed={handleReceiptParsed}
          onUpdateItem={handleUpdateItem}
          isProcessing={isProcessing}
          setIsProcessing={setIsProcessing}
        />
        <ChatPane
          receiptData={receiptData}
          assignments={assignments}
          onCommandProcessed={handleCommandProcessed}
          isProcessing={isProcessing}
          setIsProcessing={setIsProcessing}
        />
      </div>
    </div>
  )
}

export default App

import { Expense, ExpenseSplit, User, GroupMember } from '../models/index.js';
import { Op } from 'sequelize';

// Store for learning user item preferences
// In production, this would be in a database table
const itemPreferences = new Map();

/**
 * Record an item assignment for learning
 */
export function recordItemAssignment(userId, itemName, groupId) {
  const normalizedItem = normalizeItemName(itemName);
  const key = `${groupId}:${normalizedItem}`;
  
  if (!itemPreferences.has(key)) {
    itemPreferences.set(key, new Map());
  }
  
  const userCounts = itemPreferences.get(key);
  userCounts.set(userId, (userCounts.get(userId) || 0) + 1);
}

/**
 * Get suggested assignees for an item based on past patterns
 */
export function getSuggestedAssignees(itemName, groupId, members) {
  const normalizedItem = normalizeItemName(itemName);
  const key = `${groupId}:${normalizedItem}`;
  
  if (!itemPreferences.has(key)) {
    // Try to find similar items
    const similarKey = findSimilarItem(normalizedItem, groupId);
    if (!similarKey) return [];
    
    const userCounts = itemPreferences.get(similarKey);
    return rankSuggestions(userCounts, members);
  }
  
  const userCounts = itemPreferences.get(key);
  return rankSuggestions(userCounts, members);
}

/**
 * Normalize item name for matching
 */
function normalizeItemName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Find similar items using fuzzy matching
 */
function findSimilarItem(itemName, groupId) {
  const words = itemName.split(' ').filter(w => w.length > 2);
  
  for (const [key] of itemPreferences) {
    if (!key.startsWith(`${groupId}:`)) continue;
    
    const existingItem = key.split(':')[1];
    const existingWords = existingItem.split(' ');
    
    // Check for word overlap
    const overlap = words.filter(w => existingWords.some(ew => 
      ew.includes(w) || w.includes(ew)
    ));
    
    if (overlap.length > 0) {
      return key;
    }
  }
  
  return null;
}

/**
 * Rank suggestions by frequency
 */
function rankSuggestions(userCounts, members) {
  if (!userCounts || userCounts.size === 0) return [];
  
  const memberIds = new Set(members.map(m => m.id));
  const suggestions = [];
  
  let totalCount = 0;
  for (const count of userCounts.values()) {
    totalCount += count;
  }
  
  for (const [userId, count] of userCounts) {
    if (!memberIds.has(userId)) continue;
    
    const member = members.find(m => m.id === userId);
    if (!member) continue;
    
    const confidence = Math.min(count / totalCount, 0.95);
    suggestions.push({
      userId,
      name: member.name,
      confidence: Math.round(confidence * 100) / 100,
      count
    });
  }
  
  return suggestions.sort((a, b) => b.confidence - a.confidence);
}

/**
 * Get AI-powered suggestions for all items in a receipt
 */
export async function getReceiptSuggestions(items, groupId, members, genAI) {
  // First, get pattern-based suggestions
  const patternSuggestions = items.map(item => ({
    itemId: item.id,
    itemName: item.name,
    suggestions: getSuggestedAssignees(item.name, groupId, members)
  }));
  
  // If we have AI available, enhance with contextual suggestions
  if (genAI) {
    try {
      const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash-exp',
        generationConfig: { responseMimeType: 'application/json' }
      });
      
      const memberList = members.map(m => ({ id: m.id, name: m.name }));
      const itemList = items.map((item, idx) => ({
        id: idx,
        name: item.name,
        price: item.price,
        existingSuggestions: patternSuggestions[idx]?.suggestions || []
      }));
      
      const prompt = `You are a bill splitting assistant. Based on item names and context, suggest which group members might want each item.

Items: ${JSON.stringify(itemList)}
Group members: ${JSON.stringify(memberList)}

Consider:
- Food items: match dietary preferences (vegetarian items to likely vegetarians, etc.)
- Drinks: alcoholic vs non-alcoholic
- Shared items: appetizers, sides often split by everyone
- Individual items: main courses usually one person

Return a JSON object:
{
  "suggestions": [
    {
      "itemId": 0,
      "suggestedMembers": [
        {"userId": 1, "confidence": 0.8, "reason": "Brief reason"}
      ]
    }
  ]
}

Be conservative - only suggest with confidence > 0.5. If unsure, return empty array for that item.`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      const jsonText = response.text();
      
      const aiSuggestions = JSON.parse(jsonText);
      
      // Merge AI suggestions with pattern suggestions
      for (const aiItem of aiSuggestions.suggestions || []) {
        const idx = aiItem.itemId;
        if (idx >= 0 && idx < patternSuggestions.length) {
          const existing = patternSuggestions[idx].suggestions;
          
          for (const aiSug of aiItem.suggestedMembers || []) {
            const existingIdx = existing.findIndex(s => s.userId === aiSug.userId);
            if (existingIdx >= 0) {
              // Boost confidence if AI agrees
              existing[existingIdx].confidence = Math.min(
                existing[existingIdx].confidence + 0.1,
                0.95
              );
              existing[existingIdx].aiReason = aiSug.reason;
            } else if (aiSug.confidence >= 0.5) {
              // Add new AI suggestion
              const member = members.find(m => m.id === aiSug.userId);
              if (member) {
                existing.push({
                  userId: aiSug.userId,
                  name: member.name,
                  confidence: aiSug.confidence,
                  aiReason: aiSug.reason,
                  isAISuggestion: true
                });
              }
            }
          }
          
          // Re-sort by confidence
          existing.sort((a, b) => b.confidence - a.confidence);
        }
      }
    } catch (error) {
      console.error('AI suggestion error:', error);
      // Fall back to pattern-only suggestions
    }
  }
  
  return patternSuggestions;
}

/**
 * Learn from confirmed assignments
 */
export function learnFromAssignments(items, assignments, groupId) {
  for (const item of items) {
    const itemAssignments = assignments[item.id] || [];
    for (const userId of itemAssignments) {
      recordItemAssignment(userId, item.name, groupId);
    }
  }
}

export default {
  recordItemAssignment,
  getSuggestedAssignees,
  getReceiptSuggestions,
  learnFromAssignments
};


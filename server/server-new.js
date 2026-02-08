import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from the server directory
const result = dotenv.config({ path: join(__dirname, '.env') });
if (result.error) {
  console.log('Error loading .env file:', result.error);
}
console.log('Loaded .env file from:', join(__dirname, '.env'));
console.log('DATABASE_URL:', process.env.DATABASE_URL ? 'Set' : 'Not Set');
console.log('SUPABASE_DB_URL:', process.env.SUPABASE_DB_URL ? 'Set' : 'Not Set');

import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';
import sequelize, { testConnection } from './config/database.js';
import './models/index.js'; // Load models and associations
import { authenticateToken } from './middleware/auth.js';
import { signup, login, me, updateProfile, changePassword, verifyOTP, resendOTP, signupValidation, loginValidation, verifyOtpValidation, resendOtpValidation } from './controllers/authController.js';
import groupController from './controllers/groupController.js';
import expenseController from './controllers/expenseController.js';
import commentController from './controllers/commentController.js';
import recurringExpenseController from './controllers/recurringExpenseController.js';
import attachmentController from './controllers/attachmentController.js';
import exportController from './controllers/exportController.js';
import simplifyDebtsController from './controllers/simplifyDebtsController.js';
import activityController from './controllers/activityController.js';
import currencyController from './controllers/currencyController.js';
import categoryController from './controllers/categoryController.js';
import statisticsController from './controllers/statisticsController.js';
import budgetController from './controllers/budgetController.js';
import friendExpenseController from './controllers/friendExpenseController.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ============================================================================
// HARDENING MIDDLEWARE (Logging, Rate Limiting)
// ============================================================================

// Simple Logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms - IP: ${req.ip}`);
  });
  next();
});

// Simple In-Memory Rate Limiter
const rateLimits = new Map();

const createRateLimiter = (windowMs, max, message) => {
  return (req, res, next) => {
    const ip = req.ip;
    const now = Date.now();
    
    // Clean up old entries occasionally (simple garbage collection)
    if (Math.random() < 0.01) {
      for (const [key, data] of rateLimits.entries()) {
        if (now - data.startTime > windowMs) {
          rateLimits.delete(key);
        }
      }
    }

    if (!rateLimits.has(ip)) {
      rateLimits.set(ip, { count: 1, startTime: now });
      return next();
    }

    const data = rateLimits.get(ip);
    
    // Reset if window passed
    if (now - data.startTime > windowMs) {
      data.count = 1;
      data.startTime = now;
      return next();
    }

    data.count++;
    
    if (data.count > max) {
      return res.status(429).json({ error: message || 'Too many requests, please try again later.' });
    }

    next();
  };
};

// General API Rate Limit (100 req per 15 min)
const apiLimiter = createRateLimiter(15 * 60 * 1000, 300, 'Too many requests');
app.use('/api', apiLimiter);

// Auth Rate Limit (Login/Signup - 10 req per 5 min)
const authLimiter = createRateLimiter(5 * 60 * 1000, 20, 'Too many login attempts');
app.use('/api/auth', authLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);

// AI Rate Limit (20 req per 5 min)
const aiLimiter = createRateLimiter(5 * 60 * 1000, 20, 'Too many AI requests');
app.use('/api/parse-receipt', aiLimiter);
app.use('/api/process-command', aiLimiter);

// Initialize Gemini AI
let genAI;
try {
  const apiKey = process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    console.warn('Warning: GOOGLE_API_KEY is not set in environment variables');
  }
  genAI = new GoogleGenerativeAI(apiKey);
} catch (error) {
  console.error('Google Gemini client initialization error:', error.message);
}

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

app.post('/api/auth/signup', signupValidation, signup);
app.post('/api/auth/login', loginValidation, login);
app.post('/api/auth/verify-otp', verifyOtpValidation, verifyOTP);
app.post('/api/auth/resend-otp', resendOtpValidation, resendOTP);
app.get('/api/auth/me', authenticateToken, me);
app.put('/api/auth/profile', authenticateToken, updateProfile);
app.put('/api/auth/change-password', authenticateToken, changePassword);

// ============================================================================
// RECEIPT PARSING (Updated to integrate with expenses)
// ============================================================================

app.post('/api/parse-receipt', upload.single('image'), async (req, res) => {
  try {
    console.log('========== RECEIPT PARSING REQUEST ==========');
    console.log('Request received at:', new Date().toISOString());

    if (!req.file) {
      console.error('No file in request');
      return res.status(400).json({ error: 'No image file provided' });
    }

    console.log('File received:', {
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size
    });

    // Check if API key exists
    if (!genAI) {
      console.error('Google Gemini AI client not initialized');
      return res.status(500).json({
        error: 'Failed to parse receipt',
        details: 'AI service not configured. Please check GOOGLE_API_KEY in server/.env file'
      });
    }

    const imageBase64 = req.file.buffer.toString('base64');
    const imageMimeType = req.file.mimetype;

    console.log('Image processed:', {
      base64Length: imageBase64.length,
      mimeType: imageMimeType
    });

    // Use Gemini 2.0 Flash Experimental
    let model;
    try {
      model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });
      console.log('Model initialized: gemini-2.0-flash-exp');
    } catch (modelError) {
      console.error('Error initializing model:', modelError);
      throw new Error('Failed to initialize AI model: ' + modelError.message);
    }

    const prompt = `Analyze this receipt image and extract all items with their prices. Also detect the category of expense. Return a JSON object with this exact structure:
{
  "items": [
    {"name": "Item Name", "price": 12.99},
    {"name": "Another Item", "price": 8.50}
  ],
  "subtotal": 21.49,
  "tax": 1.72,
  "tip": 0,
  "total": 23.21,
  "category": "Food & Dining",
  "suggestedDescription": "Restaurant bill"
}

Categories must be one of: Groceries, Electricity, Gas/Utilities, Rent, Internet/Mobile, Entertainment, Food & Dining, Transportation, Shopping, Healthcare, Other

If tax or tip are not visible, set them to 0. Make sure all prices are numbers, not strings. Return ONLY the JSON object, no other text.`;

    const imagePart = {
      inlineData: {
        data: imageBase64,
        mimeType: imageMimeType
      }
    };

    console.log('Calling Gemini API...');

    let result;
    try {
      result = await model.generateContent([prompt, imagePart]);
      console.log('Gemini API call successful');
    } catch (apiError) {
      console.error('Gemini API call failed:', apiError);

      if (apiError.message?.includes('API_KEY_INVALID') || apiError.message?.includes('API key not valid')) {
        throw new Error('Invalid Google API key. Please check your GOOGLE_API_KEY in server/.env');
      }
      if (apiError.message?.includes('quota')) {
        throw new Error('API quota exceeded. Please check your Google Cloud quota limits.');
      }
      if (apiError.message?.includes('SAFETY')) {
        throw new Error('Image was blocked by safety filters. Please try a different image.');
      }

      throw new Error('Gemini API error: ' + apiError.message);
    }

    const response = await result.response;
    const content = response.text();

    console.log('Gemini response received:', {
      length: content.length,
      preview: content.substring(0, 200)
    });

    // Extract JSON from the response
    let jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      jsonMatch = [jsonMatch[1]];
    } else {
      jsonMatch = content.match(/\{[\s\S]*\}/);
    }

    if (!jsonMatch) {
      console.error('Could not find JSON in response:', content);
      throw new Error('Could not extract receipt data from AI response. Response: ' + content.substring(0, 200));
    }

    console.log('JSON extracted from response');

    let receiptData;
    try {
      receiptData = JSON.parse(jsonMatch[0]);
      console.log('Receipt data parsed successfully:', receiptData);
    } catch (parseError) {
      console.error('JSON parse error:', parseError);
      console.error('Attempted to parse:', jsonMatch[0]);
      throw new Error('Failed to parse AI response as JSON: ' + parseError.message);
    }

    // Validate the receipt data structure
    if (!receiptData.items || !Array.isArray(receiptData.items)) {
      throw new Error('Invalid receipt data: missing or invalid items array');
    }

    console.log('Receipt parsed successfully, returning data');
    console.log('==========================================');
    res.json(receiptData);
  } catch (error) {
    console.error('========== ERROR PARSING RECEIPT ==========');
    console.error('Error message:', error.message);
    console.error('Error name:', error.name);
    console.error('Error stack:', error.stack);

    if (error.status) console.error('HTTP Status:', error.status);
    if (error.statusText) console.error('Status Text:', error.statusText);
    if (error.errorDetails) console.error('Error Details:', error.errorDetails);

    console.error('==========================================');

    const errorMessage = error.message || 'Unknown error';

    res.status(500).json({
      error: 'Failed to parse receipt',
      details: errorMessage
    });
  }
});

// ============================================================================
// COMMAND PROCESSING (Chat assistant)
// ============================================================================

app.post('/api/process-command', async (req, res) => {
  try {
    console.log('========== COMMAND PROCESSING REQUEST ==========');
    console.log('Request received at:', new Date().toISOString());

    const { command, items, currentAssignments } = req.body;

    console.log('Command:', command);
    console.log('Items count:', items?.length);
    console.log('Current assignments:', currentAssignments);

    if (!command || !items) {
      console.error('Missing command or items');
      return res.status(400).json({ error: 'Command and items are required' });
    }

    if (!genAI) {
      console.error('Google Gemini AI client not initialized');
      return res.status(500).json({
        error: 'Failed to process command',
        details: 'AI service not configured. Please check GOOGLE_API_KEY in server/.env file'
      });
    }

    let model;
    try {
      model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash-exp',
        generationConfig: {
          responseMimeType: 'application/json'
        }
      });
      console.log('Model initialized for command processing');
    } catch (modelError) {
      console.error('Error initializing model:', modelError);
      throw new Error('Failed to initialize AI model: ' + modelError.message);
    }

    const prompt = `You are a bill splitting assistant. Given a natural language command and a list of receipt items, determine which items should be assigned to which people.

Available items: ${JSON.stringify(items.map((item, idx) => ({ id: idx, name: item.name, price: item.price })))}

Current assignments: ${JSON.stringify(currentAssignments || {})}

User command: ${command}

Return a JSON object with this structure:
{
  "assignments": [
    {"itemId": 0, "people": ["Person1", "Person2"]},
    {"itemId": 1, "people": ["Person3"]}
  ]
}

Match items by name (be flexible with variations). If multiple people are mentioned, they share the item equally. Return ONLY the JSON object.`;

    console.log('Calling Gemini API for command processing...');

    let result;
    try {
      result = await model.generateContent(prompt);
      console.log('Gemini API call successful for command');
    } catch (apiError) {
      console.error('Gemini API call failed:', apiError);

      if (apiError.message?.includes('API_KEY_INVALID') || apiError.message?.includes('API key not valid')) {
        throw new Error('Invalid Google API key. Please check your GOOGLE_API_KEY in server/.env');
      }
      if (apiError.message?.includes('quota')) {
        throw new Error('API quota exceeded. Please check your Google Cloud quota limits.');
      }

      throw new Error('Gemini API error: ' + apiError.message);
    }

    const response = await result.response;
    const jsonText = response.text();

    console.log('Gemini response received:', {
      length: jsonText.length,
      preview: jsonText.substring(0, 200)
    });

    let parsedResult;
    try {
      parsedResult = JSON.parse(jsonText);
      console.log('Command response parsed successfully:', parsedResult);
    } catch (parseError) {
      console.error('JSON parse error:', parseError);
      console.error('Attempted to parse:', jsonText);
      throw new Error('Failed to parse AI response as JSON: ' + parseError.message);
    }

    if (!parsedResult.assignments || !Array.isArray(parsedResult.assignments)) {
      console.error('Invalid response structure:', parsedResult);
      throw new Error('AI returned invalid response structure');
    }

    console.log('Command processed successfully, returning assignments');
    console.log('==========================================');
    res.json(parsedResult);
  } catch (error) {
    console.error('========== ERROR PROCESSING COMMAND ==========');
    console.error('Error message:', error.message);
    console.error('Error name:', error.name);
    console.error('Error stack:', error.stack);

    if (error.status) console.error('HTTP Status:', error.status);
    if (error.statusText) console.error('Status Text:', error.statusText);
    if (error.errorDetails) console.error('Error Details:', error.errorDetails);

    console.error('==========================================');

    const errorMessage = error.message || 'Unknown error';
    res.status(500).json({ error: 'Failed to process command', details: errorMessage });
  }
});

// ============================================================================
// AI EXPENSE CAPTURE (Natural language → structured expense draft)
// ============================================================================

import suggestionService from './services/suggestionService.js';
import trustService from './services/trustService.js';

app.post('/api/ai/parse-expense', authenticateToken, async (req, res) => {
  try {
    console.log('========== AI EXPENSE PARSE REQUEST ==========');
    const { text, groupId } = req.body;
    const userId = req.user.id;

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text input is required' });
    }

    if (!genAI) {
      return res.status(500).json({
        error: 'AI service not configured',
        details: 'Please check GOOGLE_API_KEY in server/.env file'
      });
    }

    // Get group members if groupId provided
    let members = [];
    if (groupId) {
      const GroupMember = (await import('./models/index.js')).GroupMember;
      const User = (await import('./models/index.js')).User;
      const groupMembers = await GroupMember.findAll({
        where: { groupId },
        include: [{ model: User, as: 'user', attributes: ['id', 'name'] }]
      });
      members = groupMembers.map(gm => ({ id: gm.user.id, name: gm.user.name }));
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash-exp',
      generationConfig: { responseMimeType: 'application/json' }
    });

    const today = new Date().toISOString().split('T')[0];
    const memberList = members.length > 0
      ? `Available group members: ${JSON.stringify(members)}`
      : 'No group members provided - use names mentioned in text.';

    const prompt = `You are an expense parsing assistant. Parse the following natural language expense description into a structured expense object.

User input: "${text}"

Today's date: ${today}
${memberList}

Return a JSON object with this exact structure:
{
  "description": "Brief description of expense",
  "amount": 0.00,
  "category": "food|groceries|transport|entertainment|utilities|rent|shopping|healthcare|other",
  "date": "YYYY-MM-DD",
  "paidBy": "Name of person who paid (or null if unclear)",
  "paidById": null,
  "splitType": "equal|custom|exclude",
  "splitDetails": {
    "type": "equal|custom|exclude",
    "excludeMembers": ["names to exclude from split"],
    "customAmounts": {}
  },
  "confidence": 0.0 to 1.0,
  "suggestions": ["any clarifying questions or suggestions"]
}

Rules:
- Parse dates like "yesterday", "last Friday", "2 days ago" relative to today
- Match member names flexibly (Alice = alice = ALICE)
- For "split equally minus X", set splitType to "exclude" and add X to excludeMembers
- For "X paid", set paidBy to X and try to match paidById from members
- Detect category from context (dinner/lunch = food, uber/taxi = transport, etc.)
- Set confidence based on how clear the input was
- Add suggestions if input is ambiguous

Return ONLY the JSON object.`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const jsonText = response.text();

    let parsedExpense;
    try {
      parsedExpense = JSON.parse(jsonText);
    } catch (parseError) {
      // Try to extract JSON from response
      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedExpense = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Failed to parse AI response');
      }
    }

    // Try to match paidBy name to member ID
    if (parsedExpense.paidBy && members.length > 0) {
      const payer = members.find(m =>
        m.name.toLowerCase().includes(parsedExpense.paidBy.toLowerCase()) ||
        parsedExpense.paidBy.toLowerCase().includes(m.name.toLowerCase())
      );
      if (payer) {
        parsedExpense.paidById = payer.id;
      }
    }

    // Match exclude members to IDs
    if (parsedExpense.splitDetails?.excludeMembers && members.length > 0) {
      parsedExpense.splitDetails.excludeMemberIds = parsedExpense.splitDetails.excludeMembers
        .map(name => {
          const member = members.find(m =>
            m.name.toLowerCase().includes(name.toLowerCase()) ||
            name.toLowerCase().includes(m.name.toLowerCase())
          );
          return member?.id;
        })
        .filter(Boolean);
    }

    console.log('AI expense parse result:', parsedExpense);
    res.json({
      success: true,
      expense: parsedExpense,
      members
    });

  } catch (error) {
    console.error('AI expense parse error:', error);
    res.status(500).json({
      error: 'Failed to parse expense',
      details: error.message
    });
  }
});

// ============================================================================
// ITEM SUGGESTIONS API (Receipt item assignment suggestions)
// ============================================================================

app.post('/api/ai/item-suggestions', authenticateToken, async (req, res) => {
  try {
    const { items, groupId } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    if (!groupId) {
      return res.status(400).json({ error: 'Group ID is required' });
    }

    // Get group members
    const GroupMember = (await import('./models/index.js')).GroupMember;
    const User = (await import('./models/index.js')).User;
    const groupMembers = await GroupMember.findAll({
      where: { groupId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }]
    });
    const members = groupMembers.map(gm => ({ id: gm.user.id, name: gm.user.name }));

    // Get suggestions
    const suggestions = await suggestionService.getReceiptSuggestions(
      items.map((item, idx) => ({ id: idx, name: item.name, price: item.price })),
      groupId,
      members,
      genAI
    );

    res.json({
      success: true,
      suggestions,
      members
    });

  } catch (error) {
    console.error('Item suggestions error:', error);
    res.status(500).json({
      error: 'Failed to get suggestions',
      details: error.message
    });
  }
});

// Learn from confirmed item assignments
app.post('/api/ai/learn-assignments', authenticateToken, async (req, res) => {
  try {
    const { items, assignments, groupId } = req.body;

    if (!items || !assignments || !groupId) {
      return res.status(400).json({ error: 'Items, assignments, and groupId are required' });
    }

    suggestionService.learnFromAssignments(items, assignments, groupId);

    res.json({ success: true, message: 'Assignments learned' });

  } catch (error) {
    console.error('Learn assignments error:', error);
    res.status(500).json({ error: 'Failed to learn assignments' });
  }
});

// ============================================================================
// GROUPS ROUTES
// ============================================================================

app.post('/api/groups', authenticateToken, groupController.createGroup);
app.get('/api/groups', authenticateToken, groupController.getUserGroups);
app.get('/api/groups/:id', authenticateToken, groupController.getGroupDetails);
app.put('/api/groups/:id', authenticateToken, groupController.updateGroup);
app.delete('/api/groups/:id', authenticateToken, groupController.deleteGroup);
app.post('/api/groups/:id/members', authenticateToken, groupController.addMember);
app.delete('/api/groups/:id/members/:userId', authenticateToken, groupController.removeMember);

// ============================================================================
// EXPENSES ROUTES
// ============================================================================

app.post('/api/groups/:groupId/expenses', authenticateToken, expenseController.createExpense);
app.get('/api/groups/:groupId/expenses', authenticateToken, expenseController.getGroupExpenses);
app.get('/api/expenses/:id', authenticateToken, expenseController.getExpenseDetails);
app.put('/api/expenses/:id', authenticateToken, expenseController.updateExpense);
app.delete('/api/expenses/:id', authenticateToken, expenseController.deleteExpense);
app.get('/api/groups/:groupId/balances', authenticateToken, expenseController.getGroupBalances);
app.get('/api/groups/:groupId/users/:userId/expenses', authenticateToken, expenseController.getUserExpensesInGroup);

// ============================================================================
// COMMENTS ROUTES
// ============================================================================

app.post('/api/expenses/:expenseId/comments', authenticateToken, commentController.createCommentValidation, commentController.addComment);
app.get('/api/expenses/:expenseId/comments', authenticateToken, commentController.getComments);
app.put('/api/comments/:commentId', authenticateToken, commentController.updateComment);
app.delete('/api/comments/:commentId', authenticateToken, commentController.deleteComment);

// ============================================================================
// RECURRING EXPENSES ROUTES
// ============================================================================

app.post('/api/groups/:groupId/recurring-expenses', authenticateToken, recurringExpenseController.createRecurringExpenseValidation, recurringExpenseController.createRecurringExpense);
app.get('/api/groups/:groupId/recurring-expenses', authenticateToken, recurringExpenseController.getGroupRecurringExpenses);
app.put('/api/recurring-expenses/:id', authenticateToken, recurringExpenseController.updateRecurringExpense);
app.delete('/api/recurring-expenses/:id', authenticateToken, recurringExpenseController.deleteRecurringExpense);
app.post('/api/recurring-expenses/process', authenticateToken, recurringExpenseController.processDueRecurringExpenses);

// ============================================================================
// ATTACHMENTS ROUTES
// ============================================================================

app.post('/api/expenses/:expenseId/attachments', authenticateToken, upload.single('file'), attachmentController.uploadAttachment);
app.get('/api/expenses/:expenseId/attachments', authenticateToken, attachmentController.getAttachments);
app.get('/api/attachments/:attachmentId', authenticateToken, attachmentController.getAttachment);
app.delete('/api/attachments/:attachmentId', authenticateToken, attachmentController.deleteAttachment);
app.get('/api/groups/:groupId/attachments', authenticateToken, attachmentController.getGroupAttachments);

// ============================================================================
// EXPORT ROUTES
// ============================================================================

app.get('/api/groups/:groupId/export/csv', authenticateToken, exportController.exportToCSV);
app.get('/api/groups/:groupId/export/json', authenticateToken, exportController.exportToJSON);

// ============================================================================
// SIMPLIFY DEBTS ROUTES
// ============================================================================

app.get('/api/groups/:groupId/simplify-debts', authenticateToken, simplifyDebtsController.getSimplifiedDebts);
app.post('/api/groups/:groupId/settlements', authenticateToken, simplifyDebtsController.createSettlement);
app.get('/api/groups/:groupId/settlements', authenticateToken, simplifyDebtsController.getGroupSettlements);

// ============================================================================
// ACTIVITY FEED ROUTES
// ============================================================================

app.get('/api/activity', authenticateToken, activityController.getActivityFeed);
app.get('/api/groups/:groupId/activity', authenticateToken, activityController.getGroupActivity);

// ============================================================================
// CURRENCY ROUTES
// ============================================================================

app.get('/api/currencies', authenticateToken, currencyController.getCurrencies);
app.post('/api/currencies/convert', authenticateToken, currencyController.convertCurrency);
app.put('/api/currencies/rates', authenticateToken, currencyController.updateExchangeRates);

// ============================================================================
// CATEGORY ROUTES
// ============================================================================

app.get('/api/categories', authenticateToken, categoryController.getCategories);
app.post('/api/categories', authenticateToken, categoryController.createCategoryValidation, categoryController.createCategory);
app.put('/api/categories/:categoryId', authenticateToken, categoryController.updateCategory);
app.delete('/api/categories/:categoryId', authenticateToken, categoryController.deleteCategory);

// ============================================================================
// STATISTICS ROUTES
// ============================================================================

app.get('/api/groups/:groupId/statistics', authenticateToken, statisticsController.getGroupStatistics);
app.get('/api/statistics/user', authenticateToken, statisticsController.getUserStatistics);

// ============================================================================
// BUDGET ROUTES
// ============================================================================

app.post('/api/groups/:groupId/budgets', authenticateToken, budgetController.createBudget);
app.get('/api/groups/:groupId/budgets', authenticateToken, budgetController.getGroupBudgets);
app.put('/api/budgets/:budgetId', authenticateToken, budgetController.updateBudget);
app.delete('/api/budgets/:budgetId', authenticateToken, budgetController.deleteBudget);
app.get('/api/budgets/alerts', authenticateToken, budgetController.getBudgetAlerts);
app.post('/api/groups/:groupId/budgets/check-impact', authenticateToken, budgetController.checkBudgetImpact);
app.get('/api/budgets/weekly-digest', authenticateToken, budgetController.getWeeklyDigest);

// ============================================================================
// FRIEND EXPENSES ROUTES (Non-Group Expenses)
// ============================================================================

app.post('/api/friend-expenses', authenticateToken, friendExpenseController.createFriendExpense);
app.get('/api/friend-expenses', authenticateToken, friendExpenseController.getFriendExpenses);
app.get('/api/friends', authenticateToken, friendExpenseController.getFriends);
app.get('/api/friends/:friendId/balance', authenticateToken, friendExpenseController.getFriendBalance);

// ============================================================================
// TRUST & SAFETY ROUTES
// ============================================================================

// Check expense outlier
app.post('/api/trust/check-outlier', authenticateToken, async (req, res) => {
  try {
    const { groupId, amount, category } = req.body;
    if (!groupId || !amount) {
      return res.status(400).json({ error: 'groupId and amount are required' });
    }
    const result = await trustService.detectOutlier(groupId, parseFloat(amount), category);
    res.json(result);
  } catch (error) {
    console.error('Outlier check error:', error);
    res.status(500).json({ error: 'Failed to check outlier' });
  }
});

// Get expense history (audit trail)
app.get('/api/expenses/:expenseId/history', authenticateToken, async (req, res) => {
  try {
    const history = await trustService.getExpenseHistory(parseInt(req.params.expenseId));
    res.json({ history });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to get expense history' });
  }
});

// Soft delete expense (can be restored)
app.post('/api/expenses/:expenseId/soft-delete', authenticateToken, async (req, res) => {
  try {
    const expense = await trustService.softDeleteExpense(
      parseInt(req.params.expenseId),
      req.user.id
    );
    res.json({ message: 'Expense deleted (can be restored)', expense });
  } catch (error) {
    console.error('Soft delete error:', error);
    res.status(500).json({ error: error.message || 'Failed to delete expense' });
  }
});

// Restore soft-deleted expense
app.post('/api/expenses/:expenseId/restore', authenticateToken, async (req, res) => {
  try {
    const expense = await trustService.restoreExpense(
      parseInt(req.params.expenseId),
      req.user.id
    );
    res.json({ message: 'Expense restored', expense });
  } catch (error) {
    console.error('Restore error:', error);
    res.status(500).json({ error: error.message || 'Failed to restore expense' });
  }
});

// Update member role
app.put('/api/groups/:groupId/members/:userId/role', authenticateToken, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['owner', 'admin', 'member'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const membership = await trustService.updateMemberRole(
      parseInt(req.params.groupId),
      parseInt(req.params.userId),
      role,
      req.user.id
    );
    res.json({ message: 'Role updated', membership });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: error.message || 'Failed to update role' });
  }
});

// Check permission
app.get('/api/groups/:groupId/permission', authenticateToken, async (req, res) => {
  try {
    const { role } = req.query;
    const result = await trustService.checkPermission(
      req.user.id,
      parseInt(req.params.groupId),
      role || 'member'
    );
    res.json(result);
  } catch (error) {
    console.error('Permission check error:', error);
    res.status(500).json({ error: 'Failed to check permission' });
  }
});

// ============================================================================
// START SERVER
// ============================================================================

async function startServer() {
  try {
    // Test database connection
    await testConnection();

    app.listen(PORT, () => {
      console.log(`\n✓ Server running on http://localhost:${PORT}`);
      console.log(`✓ Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log('\nAvailable endpoints:');
      console.log('  AUTH:');
      console.log('    POST /api/auth/signup');
      console.log('    POST /api/auth/login');
      console.log('    POST /api/auth/verify-otp');
      console.log('    POST /api/auth/resend-otp');
      console.log('    GET  /api/auth/me');
      console.log('  GROUPS:');
      console.log('    POST /api/groups');
      console.log('    GET  /api/groups');
      console.log('    GET  /api/groups/:id');
      console.log('    POST /api/groups/:id/members');
      console.log('  EXPENSES:');
      console.log('    POST /api/groups/:groupId/expenses');
      console.log('    GET  /api/groups/:groupId/expenses');
      console.log('    GET  /api/groups/:groupId/balances');
      console.log('  AI:');
      console.log('    POST /api/parse-receipt');
      console.log('    POST /api/process-command');
      console.log('\n');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();


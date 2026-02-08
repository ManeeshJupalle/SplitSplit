import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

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

// Parse receipt image using Google Gemini Vision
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

    // Use Gemini 2.0 Flash Experimental - fast and reliable
    let model;
    try {
      model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });
      console.log('Model initialized: gemini-2.0-flash-exp');
    } catch (modelError) {
      console.error('Error initializing model:', modelError);
      throw new Error('Failed to initialize AI model: ' + modelError.message);
    }

    const prompt = `Analyze this receipt image and extract all items with their prices. Follow these IMPORTANT rules:

**TAX PARSING RULES:**
1. Look at the END of the receipt for tax breakdown (e.g., "A 10.25% Tax", "E 2.25% TAX")
2. Each item has a tax category letter next to its price (A, E, etc.)
3. Calculate tax for each item based on its category and the corresponding tax rate
4. Sum all item-level taxes to get the total tax

**DISCOUNT DETECTION:**
1. Lines starting with "-" followed by a tax category letter (like "-E") are DISCOUNTS
2. These apply to the item ABOVE them
3. Subtract the discount from the item's price
4. Example: If you see:
   - "ORGANIC GUAC    13.99 E"
   - "-E 00003613... -E 4.00"
   This means the guac costs 13.99 - 4.00 = 9.99

**ITEM EXTRACTION:**
1. Skip subtotal, tax, tip, and total lines
2. Skip gibberish/transaction numbers
3. For each item, extract: name, base price (after discounts), tax category
4. Clean up item names (remove codes/numbers)

**OUTPUT FORMAT:**
Return a JSON object with this exact structure:
{
  "items": [
    {"name": "Item Name", "price": 12.99, "taxCategory": "A", "taxAmount": 1.33},
    {"name": "Another Item", "price": 8.50, "taxCategory": "E", "taxAmount": 0.19}
  ],
  "subtotal": 21.49,
  "tax": 1.52,
  "taxBreakdown": {
    "A": {"rate": 10.25, "amount": 1.33},
    "E": {"rate": 2.25, "amount": 0.19}
  },
  "tip": 0,
  "total": 23.01
}

**IMPORTANT:**
- All prices must be numbers, not strings
- Apply discounts before calculating tax
- Tax per item = item price × (tax rate / 100)
- If tax breakdown not found, estimate from total tax
- Return ONLY the JSON object, no other text`;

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

      // Check for specific API errors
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

    // Extract JSON from the response (it might be wrapped in markdown code blocks)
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

    // Log more details if available
    if (error.status) console.error('HTTP Status:', error.status);
    if (error.statusText) console.error('Status Text:', error.statusText);
    if (error.errorDetails) console.error('Error Details:', error.errorDetails);

    console.error('==========================================');

    const errorMessage = error.message || 'Unknown error';

    // Return user-friendly error
    res.status(500).json({
      error: 'Failed to parse receipt',
      details: errorMessage
    });
  }
});

// Process natural language commands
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

    // Check if API key exists
    if (!genAI) {
      console.error('Google Gemini AI client not initialized');
      return res.status(500).json({
        error: 'Failed to process command',
        details: 'AI service not configured. Please check GOOGLE_API_KEY in server/.env file'
      });
    }

    // Use Gemini 2.0 Flash Experimental for fast command processing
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

      // Check for specific API errors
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

    // Parse the JSON response
    let parsedResult;
    try {
      parsedResult = JSON.parse(jsonText);
      console.log('Command response parsed successfully:', parsedResult);
    } catch (parseError) {
      console.error('JSON parse error:', parseError);
      console.error('Attempted to parse:', jsonText);
      throw new Error('Failed to parse AI response as JSON: ' + parseError.message);
    }

    // Validate the response structure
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

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

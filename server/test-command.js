import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

async function testCommandProcessing() {
  console.log('Testing Command Processing...\n');

  const apiKey = process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    console.error('ERROR: GOOGLE_API_KEY not found in .env file');
    process.exit(1);
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);

    // Sample data
    const items = [
      { id: 0, name: 'Nachos', price: 12.99 },
      { id: 1, name: 'Burger', price: 15.50 },
      { id: 2, name: 'Fries', price: 5.99 }
    ];

    const command = 'Dhruv had the nachos and Gaurav had the burger';

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash-exp',
      generationConfig: {
        responseMimeType: 'application/json'
      }
    });

    const prompt = `You are a bill splitting assistant. Given a natural language command and a list of receipt items, determine which items should be assigned to which people.

Available items: ${JSON.stringify(items)}

Current assignments: {}

User command: ${command}

Return a JSON object with this structure:
{
  "assignments": [
    {"itemId": 0, "people": ["Person1", "Person2"]},
    {"itemId": 1, "people": ["Person3"]}
  ]
}

Match items by name (be flexible with variations). If multiple people are mentioned, they share the item equally. Return ONLY the JSON object.`;

    console.log('Sending command:', command);
    console.log('Available items:', items);
    console.log('\nCalling Gemini API...\n');

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    console.log('Raw response:');
    console.log(text);
    console.log('\n---\n');

    try {
      const parsed = JSON.parse(text);
      console.log('✅ Parsed successfully!');
      console.log('Assignments:', JSON.stringify(parsed, null, 2));
    } catch (parseError) {
      console.error('❌ Failed to parse as JSON');
      console.error('Parse error:', parseError.message);
    }

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error('Full error:', error);
  }
}

testCommandProcessing();

import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

async function testGoogleAI() {
  console.log('Testing Google Gemini API...\n');

  const apiKey = process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    console.error('ERROR: GOOGLE_API_KEY not found in .env file');
    process.exit(1);
  }

  console.log('API Key found:', apiKey.substring(0, 10) + '...' + apiKey.substring(apiKey.length - 4));

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    console.log('✓ GoogleGenerativeAI client initialized');

    // First, try to list available models
    console.log('\nListing available models...');
    try {
      const models = await genAI.listModels();
      console.log('\nAvailable models:');
      for await (const model of models) {
        console.log(`  - ${model.name}`);
      }
    } catch (listError) {
      console.log('Could not list models:', listError.message);
    }

    // Try different model names
    const modelsToTry = [
      'gemini-2.0-flash-exp',
      'gemini-1.5-flash-latest',
      'gemini-1.5-flash',
      'gemini-1.5-pro-latest',
      'gemini-1.5-pro',
      'gemini-pro-vision',
      'gemini-pro',
      'models/gemini-2.0-flash-exp',
      'models/gemini-1.5-flash-latest',
      'models/gemini-1.5-flash',
      'models/gemini-1.5-pro',
      'models/gemini-pro-vision',
      'models/gemini-pro'
    ];

    let workingModel = null;
    for (const modelName of modelsToTry) {
      try {
        console.log(`\nTrying model: ${modelName}...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent('Say "Hello, API is working!" in JSON format like {"message": "..."}"');
        const response = await result.response;
        const text = response.text();

        console.log(`✓ Model ${modelName} works!`);
        console.log('Response:', text);
        workingModel = modelName;
        break;
      } catch (err) {
        console.log(`✗ Model ${modelName} failed: ${err.message}`);
      }
    }

    if (workingModel) {
      console.log('\n✅ Google Gemini API is working correctly!');
      console.log(`\nWorking model: ${workingModel}`);
      console.log('\nUpdate your server.js to use this model name.');
    } else {
      console.log('\n❌ None of the common models worked. Please check the API documentation.');
    }
  } catch (error) {
    console.error('\n❌ ERROR testing API:');
    console.error('Message:', error.message);
    console.error('\nPossible issues:');
    console.error('1. Invalid API key - Get a valid key from https://makersuite.google.com/app/apikey');
    console.error('2. API not enabled - Enable the Generative Language API in Google Cloud Console');
    console.error('3. Quota exceeded - Check your quota limits');
    console.error('4. Network issues - Check your internet connection');
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

testGoogleAI();

# Troubleshooting "Failed to parse receipt" Error

## Root Cause Identified

The error was caused by using an **outdated model name** (`gemini-1.5-flash`). The Google Gemini API has been updated and now requires the newer model name `gemini-2.0-flash-exp`.

**This has now been fixed** - the server code has been updated to use the correct model.

## Solution - FIXED! ✅

The server has been updated to use `gemini-2.0-flash-exp` which is the correct model name for the current API version.

### What was changed:
- Server now uses `gemini-2.0-flash-exp` instead of `gemini-1.5-flash`
- Both the receipt parsing and command processing endpoints have been updated
- Your API key is valid and working!

### To apply the fix:

1. **Restart the server** (Ctrl+C to stop, then):
   ```bash
   npm run dev
   ```

2. **Test the receipt upload** - it should now work!

### If you still have issues:

Run the test script to verify your setup:

```bash
cd server
node test-api.js
```

You should see:
```
✅ Google Gemini API is working correctly!
Working model: gemini-2.0-flash-exp
```

## Alternative: Use a Different AI Service (If Google API Issues Persist)

If you continue to have issues with Google Gemini, you can switch to OpenAI's GPT-4 Vision:

### Option A: Use OpenAI GPT-4 Vision

1. Get an OpenAI API key from https://platform.openai.com/api-keys
2. Install OpenAI package:
   ```bash
   cd server
   npm install openai
   ```
3. Update `server/.env`:
   ```
   OPENAI_API_KEY=your_openai_api_key_here
   PORT=3001
   ```
4. I can help you modify the server code to use OpenAI instead

## Common Issues

### Issue: "API key not valid"
- **Solution**: The API key is invalid. Get a new one from Google AI Studio

### Issue: "models/gemini-X is not found"
- **Solution**: Your API key doesn't have access to Gemini models. Make sure you're using the free tier key from AI Studio, not Google Cloud Console

### Issue: "quota exceeded"
- **Solution**: You've exceeded the free tier limits. Wait for the quota to reset or upgrade your account

### Issue: Network errors
- **Solution**: Check your internet connection and firewall settings

## Testing the Full Flow

1. Make sure the server is running on port 3001
2. Make sure the client is running on port 3002
3. Open http://localhost:3002 in your browser
4. Upload a receipt image
5. Check the server console for detailed logs

## Need More Help?

If you see error messages in the server console, they will now include:
- Exact error message from Google API
- Request details (file size, mime type)
- Response details
- Suggestions for common fixes

The improved error handling will show you exactly what's wrong!

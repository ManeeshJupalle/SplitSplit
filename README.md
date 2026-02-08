# SplitSplit - AI-Powered Bill Splitting App

A smart bill splitting application that uses AI to parse receipts and process natural language commands to split bills among friends.

## Features

- 📸 **AI Receipt Parsing**: Upload a receipt image and let AI extract items and prices
- 💬 **Natural Language Commands**: Type commands like "Dhruv had the nachos" or "Sarah and Sue shared the pizza"
- 💰 **Automatic Calculations**: Tax and tip are automatically distributed proportionally
- 📊 **Real-time Summary**: See exactly what each person owes as you assign items

## Setup

1. Install dependencies:
```bash
npm run install:all
```

2. Create a `.env` file in the `server` directory:
```
GOOGLE_API_KEY=your_google_api_key_here
PORT=3001
```

   You can get a Google API key from [Google AI Studio](https://makersuite.google.com/app/apikey)

3. Start the development servers:
```bash
npm run dev
```

The app will be available at:
- Frontend: http://localhost:3002
- Backend: http://localhost:3001

## Usage

1. Upload a receipt image by dragging and dropping or clicking the upload area
2. Wait for AI to parse the receipt items
3. Use the chat interface to assign items to people using natural language
4. View the real-time summary showing what each person owes

## Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Backend**: Node.js + Express
- **AI**: Google Gemini 3 Pro for receipt parsing (vision) and command processing


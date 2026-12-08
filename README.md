# Helio Support: AI-Powered Enterprise Customer Support Chatbot

Aria is an LLM-powered support assistant for a fictional internet provider. It understands customer questions, replies professionally, and remembers the conversation.

**Live demo:** _add your Vercel link here_
**Screenshots:** _add to `/screenshots` and embed here_

## Features
- AI chat using Groq (GPT-OSS 20B by default)
- Conversation memory (last 20 messages sent with each request)
- Professional support persona via system prompt
- Error handling: empty messages, API errors, missing API key
- Secrets in `.env`; `.env.example` provided; `.env` is git-ignored

## Tech stack
Python, Flask, Groq API, python-dotenv, HTML, CSS, JavaScript

## Installation
```bash
git clone <your-repo-url> && cd enterprise-ai-chatbot
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # then paste your Groq key (console.groq.com)
python app.py               # open http://127.0.0.1:5000
```

## Deploy to Vercel
1. Push the repo to GitHub (never commit `.env`).
2. Import it at vercel.com.
3. Add `GROQ_API_KEY` under Settings → Environment Variables, then deploy.

## How it works
The browser keeps the message history and posts it with each new message to `POST /api/chat`. Flask validates the input, prepends the system prompt, calls Groq, and returns the reply. Keeping history on the client makes the app stateless, so it works on serverless hosting.

## Structure
```
enterprise-ai-chatbot/
├── app.py
├── requirements.txt
├── vercel.json
├── .env.example
├── README.md
├── templates/index.html
└── static/{style.css, script.js}
```

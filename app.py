import os
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from groq import Groq

load_dotenv()

app = Flask(__name__)

MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip().replace(
    "openai/gpt-oss-20B", "openai/gpt-oss-20b"
)
MAX_HISTORY = 20       # messages kept as conversation memory
MAX_INPUT_CHARS = 2000

SYSTEM_PROMPT = (
    "You are Aria, an enterprise customer support assistant for Helio, a "
    "fictional internet and mobile service provider. Help customers politely "
    "and provide accurate information about billing, plans, connectivity, "
    "orders and accounts. Keep answers clear and concise, use short steps for "
    "troubleshooting, and ask one clarifying question when details are missing. "
    "Never invent policies, prices or account data; if you do not know, say so "
    "and offer to escalate to a human agent. Never ask for passwords or full "
    "card numbers."
)


def get_client():
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key or key == "your_groq_api_key_here":
        return None
    return Groq(api_key=key)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    history = data.get("history") or []

    if not message:
        return jsonify(error="Please type a message before sending."), 400
    if len(message) > MAX_INPUT_CHARS:
        return jsonify(error=f"Messages are limited to {MAX_INPUT_CHARS} characters."), 400

    client = get_client()
    if client is None:
        return jsonify(error="The server is missing GROQ_API_KEY. Add it to .env and restart."), 500

    # Conversation memory: the client sends prior turns; keep only valid, recent ones.
    clean = [
        {"role": m["role"], "content": str(m["content"])[:MAX_INPUT_CHARS]}
        for m in history
        if isinstance(m, dict) and m.get("role") in ("user", "assistant") and m.get("content")
    ][-MAX_HISTORY:]

    messages = [{"role": "system", "content": SYSTEM_PROMPT}, *clean,
                {"role": "user", "content": message}]

    models = [MODEL, "openai/gpt-oss-20b", "openai/gpt-oss-120b"]
    tried_models = []

    for model in dict.fromkeys(models):
        tried_models.append(model)
        try:
            completion = client.chat.completions.create(
                model=model, messages=messages, temperature=0.4, max_tokens=600
            )
            reply = completion.choices[0].message.content
            if reply:
                return jsonify(reply=reply)
        except Exception as exc:  # API errors: auth, rate limit, network
            status = getattr(exc, "status_code", None)
            should_fallback = status in (400, 404)
            if should_fallback:
                app.logger.warning("Groq model %s is unavailable (%s): %s", model, status, exc)
                continue

            if status == 401:
                text = "The API key was rejected. Check GROQ_API_KEY."
            elif status == 429:
                text = "Too many requests right now. Wait a moment and try again."
            else:
                text = "The AI service is unavailable. Try again shortly."
            app.logger.exception("Groq error while using model %s: %s", model, exc)
            return jsonify(error=text), 502

    app.logger.error("All Groq model attempts failed: %s", ", ".join(tried_models))
    return jsonify(error="The AI service is unavailable. Try again shortly."), 502


if __name__ == "__main__":
    app.run(debug=True)

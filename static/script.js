const log = document.getElementById("log");
const welcome = document.getElementById("welcome");
const form = document.getElementById("form");
const input = document.getElementById("input");
const send = document.getElementById("send");
const chips = document.getElementById("chips");
const conversationList = document.getElementById("conversation-list");
const appShell = document.querySelector(".app-shell");
const searchInput = document.getElementById("conversation-search");

const STORAGE_KEY = "helio-aria-conversations";
let conversations = loadConversations();
let activeId = null;
let history = [];
let isLoading = false;

function loadConversations() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveConversations() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  renderConversationList(searchInput.value);
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function renderMarkdown(text) {
  const escaped = escapeHtml(text);
  const codeBlocks = [];
  let result = escaped.replace(/```(?:([\w-]+)\n)?([\s\S]*?)```/g, (_, language, code) => {
    const index = codeBlocks.length;
    codeBlocks.push({ code: code.trimEnd() });
    return `\uE000${index}\uE001`;
  });

  result = result
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

  result = result.split(/\n{2,}/).map((block) => {
    if (/^\uE000\d+\uE001$/.test(block.trim())) return block.trim();
    if (/^[-*] /.test(block.trim())) {
      const items = block.split(/\n/).filter((line) => /^[-*] /.test(line.trim()))
        .map((line) => `<li>${line.trim().replace(/^[-*]\s*/, "")}</li>`).join("");
      return `<ul>${items}</ul>`;
    }
    if (/^\d+\.\s/.test(block.trim())) {
      const items = block.split(/\n/).filter((line) => /^\d+\.\s/.test(line.trim()))
        .map((line) => `<li>${line.trim().replace(/^\d+\.\s*/, "")}</li>`).join("");
      return `<ol>${items}</ol>`;
    }
    if (block.includes("|") && block.includes("---")) return renderSimpleTable(block);
    return `<p>${block.replace(/\n/g, "<br>")}</p>`;
  }).join("");

  codeBlocks.forEach((block, index) => {
    result = result.replace(
      `\uE000${index}\uE001`,
      `<div class="code-block"><button class="copy-code" type="button" data-copy="${encodeURIComponent(block.code)}" aria-label="Copy code" title="Copy code"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="10" height="10" rx="2"/><path d="M15 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg></button><pre><code>${escapeHtml(block.code)}</code></pre></div>`
    );
  });
  return result;
}

function renderSimpleTable(block) {
  const rows = block.split("\n").filter(Boolean).filter((row) => !/^\|?\s*:?-{3}/.test(row));
  if (rows.length < 2) return `<p>${block}</p>`;
  const toCells = (row) => row.split("|").map((cell) => cell.trim()).filter((cell, i, all) => !(i === 0 && cell === "") && !(i === all.length - 1 && cell === ""));
  const head = toCells(rows[0]).map((cell) => `<th>${cell}</th>`).join("");
  const body = rows.slice(1).map((row) => `<tr>${toCells(row).map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function copyText(text, button) {
  navigator.clipboard.writeText(text).then(() => {
    if (!button) return;
    button.title = "Copied";
    setTimeout(() => { button.title = button.classList.contains("copy-code") ? "Copy code" : "Copy response"; }, 1200);
  }).catch(() => {});
}

function createMessage(role, text) {
  const el = document.createElement("article");
  el.className = `message ${role === "assistant" ? "assistant" : "user"}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7.5 16.5h9l2.25 3H5.25l2.25-3Z"/><path d="M5 14.5a7 7 0 0 1 14 0"/><path d="M12 4v3"/></svg>';
    el.appendChild(avatar);
  }

  const body = document.createElement("div");
  body.className = "message-body";
  const content = document.createElement("div");
  content.className = "message-text";
  content.innerHTML = role === "assistant" ? renderMarkdown(text) : escapeHtml(text).replace(/\n/g, "<br>");
  body.appendChild(content);

  if (role === "assistant") {
    const copy = document.createElement("button");
    copy.className = "copy-response";
    copy.type = "button";
    copy.title = "Copy response";
    copy.setAttribute("aria-label", "Copy response");
    copy.innerHTML = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="10" height="10" rx="2"/><path d="M15 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>';
    copy.addEventListener("click", () => copyText(text, copy));
    body.appendChild(copy);
  }

  el.appendChild(body);
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function createPendingMessage() {
  const el = document.createElement("article");
  el.className = "message assistant";
  el.innerHTML = '<div class="message-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7.5 16.5h9l2.25 3H5.25l2.25-3Z"/><path d="M5 14.5a7 7 0 0 1 14 0"/><path d="M12 4v3"/></svg></div><div class="message-body"><div class="message-text"><span class="typing" aria-label="Aria is typing"><i></i><i></i><i></i></span></div></div>';
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function enterConversation() {
  welcome.classList.add("hidden");
  log.classList.add("active");
  appShell.classList.remove("mobile-sidebar-open");
}

function ensureActiveConversation(firstMessage) {
  if (activeId) return activeId;
  activeId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  conversations.unshift({ id: activeId, title: firstMessage.slice(0, 48), history: [], updatedAt: Date.now() });
  saveConversations();
  return activeId;
}

function updateActiveConversation() {
  const conversation = conversations.find((item) => item.id === activeId);
  if (!conversation) return;
  conversation.history = history;
  conversation.updatedAt = Date.now();
  const firstUser = history.find((item) => item.role === "user");
  if (firstUser) conversation.title = firstUser.content.slice(0, 48);
  saveConversations();
}

async function sendMessage(text) {
  text = text.trim();
  if (!text || isLoading) { input.focus(); return; }

  enterConversation();
  ensureActiveConversation(text);
  createMessage("user", text);
  history.push({ role: "user", content: text });
  history = history.slice(-20);
  updateActiveConversation();
  input.value = "";
  resizeInput();
  send.disabled = true;
  isLoading = true;
  const pending = createPendingMessage();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, history: history.slice(0, -1) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");

    pending.innerHTML = "";
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7.5 16.5h9l2.25 3H5.25l2.25-3Z"/><path d="M5 14.5a7 7 0 0 1 14 0"/><path d="M12 4v3"/></svg>';
    const body = document.createElement("div");
    body.className = "message-body";
    const content = document.createElement("div");
    content.className = "message-text";
    content.innerHTML = renderMarkdown(data.reply);
    body.appendChild(content);
    const copy = document.createElement("button");
    copy.className = "copy-response";
    copy.type = "button";
    copy.title = "Copy response";
    copy.setAttribute("aria-label", "Copy response");
    copy.innerHTML = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="10" height="10" rx="2"/><path d="M15 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>';
    copy.addEventListener("click", () => copyText(data.reply, copy));
    body.appendChild(copy);
    pending.appendChild(avatar);
    pending.appendChild(body);

    history.push({ role: "assistant", content: data.reply });
    history = history.slice(-20);
    updateActiveConversation();
  } catch (err) {
    pending.className = "message assistant error";
    pending.innerHTML = '<div class="message-body"></div>';
    pending.querySelector(".message-body").textContent = err.message === "Failed to fetch"
      ? "Can't reach the server. Check your connection and try again."
      : err.message;
  } finally {
    isLoading = false;
    send.disabled = input.value.trim() === "";
    input.focus();
    log.scrollTop = log.scrollHeight;
  }
}

function renderConversationList(filter = "") {
  const needle = filter.trim().toLowerCase();
  conversationList.innerHTML = "";
  conversations.filter((item) => item.title.toLowerCase().includes(needle))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "conversation-item";
      if (item.id === activeId) button.classList.add("active");
      button.textContent = item.title;
      button.title = item.title;
      button.addEventListener("click", () => openConversation(item.id));
      conversationList.appendChild(button);
    });
}

function openConversation(id) {
  const conversation = conversations.find((item) => item.id === id);
  if (!conversation) return;
  activeId = id;
  history = conversation.history || [];
  log.innerHTML = "";
  enterConversation();
  history.forEach((message) => createMessage(message.role, message.content));
  renderConversationList(searchInput.value);
}

function startNewConversation() {
  activeId = null;
  history = [];
  log.innerHTML = "";
  log.classList.remove("active");
  welcome.classList.remove("hidden");
  input.value = "";
  resizeInput();
  send.disabled = true;
  renderConversationList(searchInput.value);
  appShell.classList.remove("mobile-sidebar-open");
  input.focus();
}

function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
  send.disabled = input.value.trim() === "" || isLoading;
}

form.addEventListener("submit", (event) => { event.preventDefault(); sendMessage(input.value); });
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
chips.querySelectorAll("button").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.querySelector("strong").textContent));
});
document.addEventListener("click", (event) => {
  const copyButton = event.target.closest("[data-copy]");
  if (copyButton) copyText(decodeURIComponent(copyButton.dataset.copy), copyButton);
});
document.getElementById("clear").addEventListener("click", startNewConversation);
document.getElementById("collapse-sidebar").addEventListener("click", () => appShell.classList.toggle("sidebar-collapsed"));
document.getElementById("open-sidebar").addEventListener("click", () => appShell.classList.add("mobile-sidebar-open"));
document.getElementById("sidebar-scrim").addEventListener("click", () => appShell.classList.remove("mobile-sidebar-open"));
document.getElementById("settings").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("helio-aria-theme", document.body.classList.contains("dark") ? "dark" : "light");
});
searchInput.addEventListener("input", () => renderConversationList(searchInput.value));
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
    event.preventDefault();
    startNewConversation();
  }
});

if (localStorage.getItem("helio-aria-theme") === "dark") document.body.classList.add("dark");
renderConversationList();
resizeInput();

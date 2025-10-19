// background.js
// =============================================================
// IRCChelper Background Service Worker
// Handles Gemini API requests, caching, and message routing
// =============================================================

// === CONFIG ===
const GEMINI_API_KEY = "AIzaSyARqODr8NOKRE2DREOeFYXwJS4n_ALIXMA";
const MODEL = "gemini-2.5-flash";

// === Caching memory (will reset when extension reloads) ===
const CACHE = {};

// === Listener for messages from popup.js or content scripts ===
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log("📩 [Background] Message received:", message);

  switch (message.action) {
    case "generateDescription":
      handleGenerateDescription(message, sendResponse);
      return true; // Keep connection open for async
    case "ping":
      sendResponse({ message: "pong from background" });
      return true;
    default:
      console.warn("⚠️ Unknown message action:", message.action);
      sendResponse({ success: false, error: "Unknown action" });
      return true;
  }
});

// =============================================================
// 🔹 Main: Handle Gemini Description Request
// =============================================================
async function handleGenerateDescription(message, sendResponse) {
  const question = message.question?.trim();
  if (!question) {
    sendResponse({ success: false, error: "Missing question text" });
    return;
  }

  // Check cache first
  const cached = CACHE[question.toLowerCase()];
  if (cached) {
    console.log("📦 [Cache Hit]", question);
    sendResponse({ success: true, description: cached, cached: true });
    return;
  }

  console.log("🤖 [Gemini] Generating description for:", question);

  try {
    const result = await callGeminiAPI(question);
    CACHE[question.toLowerCase()] = result; // Save to cache
    sendResponse({ success: true, description: result });
  } catch (err) {
    console.error("❌ [Gemini Error]", err);
    sendResponse({ success: false, error: err.message });
  }
}

// =============================================================
// 🔹 Gemini API Call
// =============================================================
async function callGeminiAPI(questionText) {
  const prompt = `
You are an immigration form assistant.
Explain this question clearly in one or two sentences, in plain English.
Keep it concise, neutral, and helpful for a tooltip.

Question: "${questionText}"
`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
  });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json",
        'Authorization': `Bearer ${GEMINI_API_KEY}`
     },
    body,
  });

  if (!res.ok) {
    throw new Error(`Gemini API Error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const output =
    data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
    "No description generated.";

  console.log("✅ [Gemini Response]", output);
  return output;
}

// =============================================================
// 🔹 Optional: Clear cache manually (for dev/testing)
// =============================================================
chrome.runtime.onMessage.addListener((msg, _, sendResponse) => {
  if (msg.action === "clearCache") {
    Object.keys(CACHE).forEach((key) => delete CACHE[key]);
    console.log("🧹 Cache cleared");
    sendResponse({ success: true });
    return true;
  }
});

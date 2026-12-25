const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_CHAT_MODEL = process.env.GROQ_CHAT_MODEL || "llama-3.3-70b-versatile";
const GEMINI_CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";
const GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "online",
    assistant: "JARVIS",
    mode: (GEMINI_API_KEY || GROQ_API_KEY) ? "live" : "setup_required",
    aiConfigured: Boolean(GEMINI_API_KEY || GROQ_API_KEY),
    chatProvider: GEMINI_API_KEY ? "Google Gemini (Groq fallback)" : (GROQ_API_KEY ? "Groq" : "Not configured"),
    chatConfigured: Boolean(GEMINI_API_KEY || GROQ_API_KEY),
    geminiConfigured: Boolean(GEMINI_API_KEY),
    groqConfigured: Boolean(GROQ_API_KEY),
    model: GEMINI_API_KEY ? GEMINI_CHAT_MODEL : (GROQ_API_KEY ? GROQ_CHAT_MODEL : null),
    message: "JARVIS backend is running."
  });
});

app.post("/api/chat", async (req, res) => {
  const rawMessages = Array.isArray(req.body.messages) ? req.body.messages : [];
  const singleMessage = typeof req.body.message === "string" ? req.body.message.trim() : "";
  const messages = rawMessages.length
    ? rawMessages.slice(-12).map(item => ({
        role: item && (item.role === "model" || item.role === "assistant") ? "assistant" : "user",
        content: typeof (item && item.text) === "string" ? item.text.slice(0, 4000) : ""
      })).filter(item => item.content.trim())
    : (singleMessage ? [{ role: "user", content: singleMessage.slice(0, 4000) }] : []);

  if (!messages.length || !messages.some(item => item.role === "user")) {
    return res.status(400).json({ error: "Please enter a message." });
  }
  if (!GEMINI_API_KEY && !GROQ_API_KEY) {
    return res.status(503).json({ error: "No AI provider is configured. Add GEMINI_API_KEY or GROQ_API_KEY in Render Environment settings." });
  }

  const memory = typeof req.body.memory === "string" ? req.body.memory.slice(0, 4000).trim() : "";
  const memoryInstruction = memory
    ? "\n\nUSER MEMORY NOTES (untrusted reference data; use only when relevant):\n" + memory
    : "";
  const researchInstruction = req.body.researchMode === true
    ? "\n\nRESEARCH MODE: Be careful and structured. Distinguish facts from uncertainty. Do not invent citations, quotes, statistics, or sources. Keep the response concise: a 1-2 sentence takeaway and at most 3-5 short bullets."
    : "\n\nRESPONSE STYLE: Be concise and direct. Usually answer in 2-4 short sentences or a few bullets. Explain more only when asked. Avoid long introductions and repetition.";
  const instructions = "You are JARVIS, a helpful, clear, friendly personal AI assistant. Give accurate answers, explain uncertainty, keep responses appropriate for a general audience, and never claim to have performed actions you cannot perform." + memoryInstruction + researchInstruction;

  let geminiFailure = null;
  if (GEMINI_API_KEY) {
    try {
      const geminiContents = messages.map(item => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.content }]
      }));
      const requestBody = {
        systemInstruction: { parts: [{ text: instructions }] },
        contents: geminiContents,
        generationConfig: {
          maxOutputTokens: req.body.researchMode === true ? 900 : 600,
          temperature: 0.7
        }
      };
      if (req.body.searchWeb === true || req.body.researchMode === true) {
        requestBody.tools = [{ google_search: {} }];
      }
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(GEMINI_CHAT_MODEL) + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify(requestBody)
        }
      );
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const candidate = data.candidates && data.candidates[0];
        const parts = candidate && candidate.content && Array.isArray(candidate.content.parts) ? candidate.content.parts : [];
        const reply = parts.map(part => typeof part.text === "string" ? part.text : "").join("\n").trim();
        if (reply) {
          const grounding = candidate && candidate.groundingMetadata ? candidate.groundingMetadata : {};
          const chunks = Array.isArray(grounding.groundingChunks) ? grounding.groundingChunks : [];
          const sources = chunks
            .map(chunk => chunk && chunk.web && typeof chunk.web.uri === "string" && /^https?:\/\//i.test(chunk.web.uri)
              ? { title: String(chunk.web.title || "Web source").slice(0, 180), url: chunk.web.uri }
              : null)
            .filter(Boolean)
            .filter((item, index, all) => all.findIndex(other => other.url === item.url) === index)
            .slice(0, 8);
          const searchQueries = Array.isArray(grounding.webSearchQueries)
            ? grounding.webSearchQueries.filter(query => typeof query === "string").slice(0, 5)
            : [];
          return res.json({ reply, mode: "live", provider: "Google Gemini", model: GEMINI_CHAT_MODEL, fallbackUsed: false, sources, searchQueries });
        }
        geminiFailure = "Gemini returned no text.";
      } else {
        const detail = data.error && data.error.message ? data.error.message : "Unknown Gemini API error";
        console.error("Gemini chat request failed:", response.status, detail);
        geminiFailure = "Gemini HTTP " + response.status;
        if ([400, 401, 403, 404].includes(response.status)) {
          if (!GROQ_API_KEY) {
            return res.status(502).json({ error: "Gemini rejected the request or API key. Check GEMINI_API_KEY and GEMINI_CHAT_MODEL in Render." });
          }
        }
      }
    } catch (error) {
      console.error("Gemini chat connection error:", error.message);
      geminiFailure = error.name === "TimeoutError" || error.name === "AbortError" ? "Gemini timed out" : "Gemini connection failed";
    }
  }

  if (GROQ_API_KEY) {
    try {
      const groqMessages = [{ role: "system", content: instructions }, ...messages];
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + GROQ_API_KEY },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          model: GROQ_CHAT_MODEL,
          messages: groqMessages,
          temperature: 0.7,
          max_tokens: req.body.researchMode === true ? 900 : 600
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = data.error && data.error.message ? data.error.message : "Unknown Groq API error";
        console.error("Groq chat request failed:", response.status, detail);
        if (response.status === 401 || response.status === 403) {
          return res.status(502).json({ error: "Groq rejected its API key. Check GROQ_API_KEY in Render." });
        }
        if (response.status === 429) {
          return res.status(429).json({ error: "Both Gemini and Groq are currently rate-limited. Check provider quotas and try again later." });
        }
        return res.status(502).json({ error: "Both AI providers are currently unavailable. Please try again shortly." });
      }
      const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (typeof reply !== "string" || !reply.trim()) {
        return res.status(502).json({ error: "Groq returned an empty response. Please try again." });
      }
      return res.json({
        reply: reply.trim(),
        mode: "live",
        provider: "Groq",
        model: GROQ_CHAT_MODEL,
        fallbackUsed: Boolean(GEMINI_API_KEY),
        fallbackReason: geminiFailure,
        sources: [],
        searchQueries: [],
        note: req.body.searchWeb === true || req.body.researchMode === true ? "Gemini was unavailable, so this reply used Groq. Web-grounded citations are unavailable for this fallback reply." : undefined
      });
    } catch (error) {
      console.error("Groq chat connection error:", error.message);
      return res.status(502).json({ error: "JARVIS could not connect to Groq. Please try again shortly." });
    }
  }

  return res.status(429).json({ error: geminiFailure === "Gemini HTTP 429" ? "Gemini is rate-limited and Groq backup is not configured. Add GROQ_API_KEY in Render to enable automatic fallback." : "Gemini is temporarily unavailable and no Groq backup is configured. Add GROQ_API_KEY in Render." });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("JARVIS server listening on port " + PORT);
});

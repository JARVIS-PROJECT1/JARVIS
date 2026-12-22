const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "online",
    assistant: "JARVIS",
    mode: "demo",
    message: "JARVIS backend is running."
  });
});

app.post("/api/chat", (req, res) => {
  const message = typeof req.body.message === "string"
    ? req.body.message.trim()
    : "";

  if (!message) {
    return res.status(400).json({ error: "Please enter a message." });
  }

  // Safe starter response. We will connect a cloud AI provider in a later step
  // using a server-side environment variable (never expose API keys in the browser).
  const lower = message.toLowerCase();
  let reply = "I'm online and ready. My cloud AI connection is the next upgrade. For now, I can demonstrate the JARVIS interface and basic commands.";

  if (/^(hi|hello|hey)\b/.test(lower)) {
    reply = "Hello! JARVIS systems are online. How can I help you today?";
  } else if (lower.includes("your name") || lower.includes("who are you")) {
    reply = "I am JARVIS, your cloud-based personal assistant prototype.";
  } else if (lower.includes("time")) {
    reply = "The current server time is " + new Date().toLocaleString() + ".";
  } else if (lower.includes("help") || lower.includes("what can you do")) {
    reply = "I can chat, respond to voice input, speak replies, and demonstrate a futuristic assistant dashboard. A live cloud AI connection is planned next.";
  } else if (lower.includes("thank")) {
    reply = "You're welcome. JARVIS is always ready for the next task.";
  }

  res.json({ reply, mode: "demo" });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`JARVIS server listening on port ${PORT}`);
});

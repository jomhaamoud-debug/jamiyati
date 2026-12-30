// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
function getCliArg(flag) {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && args[i + 1]) return args[i + 1];
    if (args[i].startsWith(`${flag}=`)) return args[i].slice(flag.length + 1);
  }
  return void 0;
}
var cliPort = Number(getCliArg("--port"));
var envPort = Number(process.env.PORT);
var nginxPort = Number(process.env.NGINX_PORT);
var PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort ? envPort : Number(process.env.DEFAULT_APP_PORT) || 3e3;
var HOST = getCliArg("--host") || "0.0.0.0";
var distIndexPath = path.resolve(__dirname, "dist", "index.html");
var isProd = process.env.NODE_ENV === "production" || path.basename(__filename) === "server.js" && fs.existsSync(distIndexPath) || process.env.NODE_ENV !== "development" && process.env.npm_lifecycle_event !== "dev" && fs.existsSync(distIndexPath);
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
var sanitizeServerText = (val, maxLen = 200) => {
  if (typeof val !== "string") return "";
  return val.replace(/<\s*(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "").replace(/<[^>]*>/g, "").replace(/[<>]/g, "").replace(/(javascript|vbscript)\s*:/gi, "").trim().slice(0, maxLen);
};
app.use(express.json({ limit: "10mb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "jamiyati" });
});
var TRIAL_DURATION_MS = 48 * 60 * 60 * 1e3;
var TRIAL_HASH_RE = /^[a-f0-9]{64}$/;
var trialStorePath = process.env.TRIAL_STORE_PATH || path.join(os.tmpdir(), "jamiyati_trial_registry.json");
var trialRegistry = /* @__PURE__ */ new Map();
try {
  if (fs.existsSync(trialStorePath)) {
    const raw = JSON.parse(fs.readFileSync(trialStorePath, "utf8"));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        const rec = v;
        if (TRIAL_HASH_RE.test(k) && typeof rec?.startedAt === "number" && typeof rec?.expiresAt === "number") {
          trialRegistry.set(k, { startedAt: rec.startedAt, expiresAt: rec.expiresAt });
        }
      }
    }
  }
} catch {
}
function persistTrialRegistry() {
  try {
    const obj = {};
    trialRegistry.forEach((v, k) => {
      obj[k] = v;
    });
    fs.writeFileSync(trialStorePath, JSON.stringify(obj), { mode: 384 });
  } catch {
  }
}
app.post("/api/trial/status", (req, res) => {
  const { phoneHash } = req.body;
  if (typeof phoneHash !== "string" || !TRIAL_HASH_RE.test(phoneHash)) {
    res.status(400).json({ error: "Invalid identifier format." });
    return;
  }
  const existing = trialRegistry.get(phoneHash);
  if (!existing) {
    res.json({ ok: true, used: false, status: "unused" });
    return;
  }
  const active = Date.now() < existing.expiresAt;
  res.json({
    ok: true,
    used: true,
    status: active ? "active" : "expired",
    startedAt: existing.startedAt,
    expiresAt: existing.expiresAt
  });
});
app.post("/api/trial/claim", (req, res) => {
  const { phoneHash } = req.body;
  if (typeof phoneHash !== "string" || !TRIAL_HASH_RE.test(phoneHash)) {
    res.status(400).json({ error: "Invalid identifier format." });
    return;
  }
  const existing = trialRegistry.get(phoneHash);
  if (existing) {
    const active = Date.now() < existing.expiresAt;
    res.status(409).json({
      ok: false,
      reason: "already_used",
      status: active ? "active" : "expired",
      startedAt: existing.startedAt,
      expiresAt: existing.expiresAt
    });
    return;
  }
  const startedAt = Date.now();
  const expiresAt = startedAt + TRIAL_DURATION_MS;
  trialRegistry.set(phoneHash, { startedAt, expiresAt });
  persistTrialRegistry();
  res.json({ ok: true, status: "active", startedAt, expiresAt });
});
var ALLOWED_IMAGE_TYPES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic"
]);
app.post("/api/analyze-receipt", async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body;
    if (!imageBase64 || typeof imageBase64 !== "string") {
      res.status(400).json({ error: "Receipt image data is required." });
      return;
    }
    const cleanMime = (mimeType || "image/jpeg").toLowerCase().trim();
    if (!ALLOWED_IMAGE_TYPES.has(cleanMime)) {
      res.status(400).json({
        error: "Unsupported file type. Only receipt images (JPG, PNG, WEBP) are allowed."
      });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: "Receipt reader is not configured right now. Please enter the amount manually."
      });
      return;
    }
    const rawBase64 = imageBase64.includes(",") ? imageBase64.split(",")[1] : imageBase64;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: "You are a Libyan bank transfer receipt reader (LYD / \u062F.\u0644, LyPay, North Africa Bank, Jumhouria Bank, Wahda Bank, Sahara Bank, Sadad, Mobicash). Extract the transfer amount in Libyan Dinars as a number, the reference/transaction number if visible, the bank or payment service name, the transfer date, and a short 1-sentence note in Arabic. If a field is not legible, leave it empty or null.",
      input: [
        {
          type: "image",
          mime_type: cleanMime === "image/jpg" ? "image/jpeg" : cleanMime,
          data: rawBase64
        },
        {
          type: "text",
          text: "Read this bank transfer receipt image and return the extracted fields as JSON."
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            amount: {
              type: "number",
              description: "Numeric transfer amount in Libyan Dinars (LYD). 0 if unreadable."
            },
            currency: { type: "string" },
            reference: { type: "string" },
            bankName: { type: "string" },
            date: { type: "string" },
            senderName: { type: "string" },
            confidence: {
              type: "string",
              description: "high, medium, or low"
            },
            summaryAr: { type: "string" }
          },
          required: ["amount", "confidence", "summaryAr"]
        }
      },
      generation_config: { thinking_level: "low" },
      store: false
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: "Could not read receipt details clearly. Please enter the amount manually."
      });
      return;
    }
    const parsed = JSON.parse(text);
    res.json({
      ok: true,
      receipt: {
        amount: typeof parsed.amount === "number" && Number.isFinite(parsed.amount) ? parsed.amount : 0,
        currency: sanitizeServerText(parsed.currency, 12) || "LYD",
        reference: sanitizeServerText(parsed.reference, 80),
        bankName: sanitizeServerText(parsed.bankName, 100),
        date: sanitizeServerText(parsed.date, 40),
        senderName: sanitizeServerText(parsed.senderName, 100),
        confidence: sanitizeServerText(parsed.confidence, 16) || "medium",
        summaryAr: sanitizeServerText(parsed.summaryAr, 240)
      }
    });
  } catch (err) {
    console.error("Receipt analysis error:", err);
    res.status(500).json({
      error: "Unable to analyze receipt right now. Please verify and enter the amount manually."
    });
  }
});
app.post("/api/analyze-notebook", async (req, res) => {
  try {
    const { imageBase64, mimeType, shareAmount } = req.body;
    if (!imageBase64 || typeof imageBase64 !== "string") {
      res.status(400).json({ error: "Notebook page image data is required." });
      return;
    }
    const cleanMime = (mimeType || "image/jpeg").toLowerCase().trim();
    if (!ALLOWED_IMAGE_TYPES.has(cleanMime)) {
      res.status(400).json({
        error: "Unsupported file type. Only photos (JPG, PNG, WEBP) are allowed."
      });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: "Notebook reader is not configured right now. Please add members manually or via WhatsApp text."
      });
      return;
    }
    const rawBase64 = imageBase64.includes(",") ? imageBase64.split(",")[1] : imageBase64;
    const defaultShare = typeof shareAmount === "number" && shareAmount > 0 ? shareAmount : 500;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: `You are an expert reader of handwritten Arabic and English Libyan savings-circle (\u062C\u0645\u0639\u064A\u0629 / \u0633\u0647\u0645\u064A\u0629) paper ledger notebooks. Extract every member row visible on the notebook page. For each member row return: name (Arabic or English as written), shareCount (0.5, 1, or 2 \u2014 default 1 if unspecified), paidAmount (total LYD paid so far, numeric), dueAmount (total LYD expected/owed so far, numeric \u2014 default ${defaultShare} * shareCount if not explicitly written), hasReceivedPayout (true if marked received/\u0627\u0633\u062A\u0644\u0645/\u0642\u0628\u0636/\u2713/\u062A\u0645 \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645), and note (short Arabic remark if written, e.g. \u062A\u0623\u062E\u064A\u0631 or \u0646\u0635\u0641 \u0633\u0647\u0645). Never invent fake people if the page is completely blank.`,
      input: [
        {
          type: "image",
          mime_type: cleanMime === "image/jpg" ? "image/jpeg" : cleanMime,
          data: rawBase64
        },
        {
          type: "text",
          text: `Read this handwritten notebook page carefully and return all extracted member rows with their paid and due amounts in Libyan Dinars (LYD). Default monthly share is ${defaultShare} LYD.`
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            entries: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  shareCount: { type: "number" },
                  paidAmount: { type: "number" },
                  dueAmount: { type: "number" },
                  hasReceivedPayout: { type: "boolean" },
                  note: { type: "string" }
                },
                required: ["name", "shareCount", "paidAmount", "dueAmount", "hasReceivedPayout"]
              }
            },
            summaryAr: { type: "string" }
          },
          required: ["entries", "summaryAr"]
        }
      },
      generation_config: { thinking_level: "low" },
      store: false
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: "Could not read notebook page clearly. Try a brighter, straighter photo."
      });
      return;
    }
    const parsed = JSON.parse(text);
    const entries = Array.isArray(parsed.entries) ? parsed.entries.filter((e) => e && typeof e.name === "string" && e.name.trim().length > 0).map((e) => {
      const rawShare = Number(e.shareCount);
      const shareCount = rawShare === 0.5 ? 0.5 : rawShare === 2 ? 2 : 1;
      const paidAmount = Number.isFinite(Number(e.paidAmount)) ? Math.max(0, Number(e.paidAmount)) : 0;
      const dueAmount = Number.isFinite(Number(e.dueAmount)) ? Math.max(0, Number(e.dueAmount)) : defaultShare * shareCount;
      return {
        name: sanitizeServerText(e.name, 80),
        shareCount,
        paidAmount,
        dueAmount,
        netBalance: paidAmount - dueAmount,
        hasReceivedPayout: Boolean(e.hasReceivedPayout),
        note: sanitizeServerText(e.note, 160)
      };
    }).filter((e) => e.name.length > 0) : [];
    res.json({
      ok: true,
      entries,
      summaryAr: sanitizeServerText(parsed.summaryAr, 240)
    });
  } catch (err) {
    console.error("Notebook analysis error:", err);
    res.status(500).json({
      error: "Unable to read notebook image right now. Please try again or paste names via WhatsApp."
    });
  }
});
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : void 0
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, HOST, () => {
    console.log(`Jamiyati server running on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

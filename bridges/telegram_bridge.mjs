#!/usr/bin/env node
/**
 * DropBus Optional Telegram Bridge (Zero Dependencies, Long-Polling, Zero Open Ports)
 *
 * Commands from your allowed Telegram chat:
 *   /status            Show daemon heartbeat and queue counts
 *   /review            List quarantined Tier-2 jobs waiting for approval
 *   /approve <job_id>  Approve a quarantined Tier-2 job from your phone
 *   /dismiss <job_id>  Dismiss a quarantined Tier-2 job
 *   /note <text>       Append a link, idea, or prompt to spool/notes.jsonl
 *
 * Push notifications:
 *   Automatically notifies your chat when new jobs enter review/ or finish in outbox/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const TOKEN = process.env.DROPBUS_TELEGRAM_TOKEN;
const ALLOWED_CHAT_ID = String(process.env.DROPBUS_TELEGRAM_CHAT_ID || "").trim();
if (!TOKEN || !ALLOWED_CHAT_ID) {
  console.error("Set DROPBUS_TELEGRAM_TOKEN and DROPBUS_TELEGRAM_CHAT_ID before starting the Telegram bridge.");
  process.exit(1);
}

const configPath = process.env.DROPBUS_CONFIG || path.join(ROOT, "dropbus.config.json");
const fallbackConfigPath = path.join(ROOT, "dropbus.config.example.json");
const cfg = JSON.parse(fs.readFileSync(fs.existsSync(configPath) ? configPath : fallbackConfigPath, "utf8"));
const SPOOL = path.resolve(ROOT, process.env.DROPBUS_SPOOL_DIR || cfg.spool_dir || "./spool");

const DIRS = {
  inbox: path.join(SPOOL, "inbox"),
  review: path.join(SPOOL, "review"),
  outbox: path.join(SPOOL, "outbox"),
  dismissed: path.join(SPOOL, "dismissed"),
  state: path.join(SPOOL, "state")
};
for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });

const NOTES_FILE = path.join(SPOOL, "notes.jsonl");
const API_BASE = `https://api.telegram.org/bot${TOKEN}`;

const seenOutbox = new Set(listJson(DIRS.outbox));
const seenReview = new Set(listJson(DIRS.review));
let offset = 0;

function listJson(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
}

function readJsonSafe(filePath) {
  try { return JSON.parse(fs.readFileSync(filePath, "utf8")); } catch { return null; }
}

async function sendText(text) {
  const res = await fetch(`${API_BASE}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: ALLOWED_CHAT_ID, text })
  });
  if (!res.ok) {
    console.error("Telegram sendMessage failed:", res.status, await res.text());
  }
}

async function handleCommand(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return;

  if (trimmed === "/status") {
    const hb = readJsonSafe(path.join(DIRS.state, "heartbeat.json"));
    if (!hb) {
      await sendText("DropBus daemon heartbeat not found. Is npm start running?");
      return;
    }
    const c = hb.counts || {};
    await sendText(
      `DropBus v${hb.version || "?"} (${hb.machine})\n` +
      `Inbox: ${c.inbox ?? 0} | Active: ${c.active ?? 0} | Review: ${c.review ?? 0} | Outbox: ${c.outbox ?? 0}\n` +
      `Lanes: script=${hb.lanes?.script ? "busy" : "idle"}, llm=${hb.lanes?.llm ? "busy" : "idle"}\n` +
      `Updated: ${hb.updated_at}`
    );
    return;
  }

  if (trimmed === "/review") {
    const files = listJson(DIRS.review);
    if (files.length === 0) {
      await sendText("No Tier-2 jobs waiting in review.");
      return;
    }
    const lines = files.map((f) => {
      const j = readJsonSafe(path.join(DIRS.review, f)) || {};
      return `- ${j.job_id || f}: ${j.quarantine_reason || "Tier-2 approval required"}`;
    });
    await sendText(`Quarantined jobs (${files.length}):\n${lines.join("\n")}\n\nReply /approve <job_id> or /dismiss <job_id>`);
    return;
  }

  if (trimmed.startsWith("/approve ")) {
    const target = trimmed.slice(9).trim();
    const files = listJson(DIRS.review);
    const match = files.find((f) => f === target || f === `${target}.json` || (readJsonSafe(path.join(DIRS.review, f))?.job_id === target));
    if (!match) {
      await sendText(`No quarantined job matching "${target}".`);
      return;
    }
    const src = path.join(DIRS.review, match);
    const job = readJsonSafe(src);
    job.approved_by_user = true;
    job.approved_at = new Date().toISOString();
    job.approved_via = "telegram";
    fs.writeFileSync(path.join(DIRS.inbox, match), JSON.stringify(job, null, 2));
    fs.unlinkSync(src);
    await sendText(`Approved ${job.job_id || match} and moved back to inbox.`);
    return;
  }

  if (trimmed.startsWith("/dismiss ")) {
    const target = trimmed.slice(9).trim();
    const files = listJson(DIRS.review);
    const match = files.find((f) => f === target || f === `${target}.json` || (readJsonSafe(path.join(DIRS.review, f))?.job_id === target));
    if (!match) {
      await sendText(`No quarantined job matching "${target}".`);
      return;
    }
    fs.renameSync(path.join(DIRS.review, match), path.join(DIRS.dismissed, match));
    await sendText(`Dismissed ${target}.`);
    return;
  }

  // Default or /note: capture links or notes into spool/notes.jsonl for Web AI triage
  const noteBody = trimmed.startsWith("/note ") ? trimmed.slice(6).trim() : trimmed;
  const entry = {
    source: "telegram",
    text: noteBody,
    saved_at: new Date().toISOString()
  };
  fs.appendFileSync(NOTES_FILE, JSON.stringify(entry) + "\n");
  await sendText("Saved to spool/notes.jsonl for your next Web AI session.");
}

async function pollTelegram() {
  try {
    const res = await fetch(`${API_BASE}/getUpdates?timeout=25&offset=${offset}`);
    if (!res.ok) return;
    const data = await res.json();
    for (const upd of data.result || []) {
      offset = upd.update_id + 1;
      const msg = upd.message;
      if (!msg || !msg.chat) continue;
      if (String(msg.chat.id) !== ALLOWED_CHAT_ID) continue;
      await handleCommand(msg.text || msg.caption || "");
    }
  } catch (err) {
    console.error("Telegram poll error:", err.message);
  }
}

async function watchSpool() {
  for (const f of listJson(DIRS.review)) {
    if (seenReview.has(f)) continue;
    seenReview.add(f);
    const job = readJsonSafe(path.join(DIRS.review, f)) || {};
    await sendText(
      `[DropBus Review Required]\nJob: ${job.job_id || f}\nReason: ${job.quarantine_reason || "Tier-2"}\n\nReply /approve ${job.job_id || f} or /dismiss ${job.job_id || f}`
    );
  }
  for (const f of listJson(DIRS.outbox)) {
    if (seenOutbox.has(f)) continue;
    seenOutbox.add(f);
    const res = readJsonSafe(path.join(DIRS.outbox, f)) || {};
    await sendText(
      `[DropBus ${res.status || "DONE"}]\nJob: ${res.job_id || f} (${res.lane || "script"})\nExit: ${res.exit_code ?? "?"}`
    );
  }
}

console.log(`DropBus Telegram bridge watching ${SPOOL} (chat allowlist: ${ALLOWED_CHAT_ID})`);
setInterval(watchSpool, 3000);
(async function loop() {
  while (true) {
    await pollTelegram();
  }
})();

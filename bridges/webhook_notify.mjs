#!/usr/bin/env node
/**
 * DropBus Optional Webhook Notifier (Zero Dependencies)
 * Supports ntfy.sh, Discord incoming webhooks, and Slack incoming webhooks.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const NTFY_URL = process.env.DROPBUS_NTFY_URL || "";
const DISCORD_URL = process.env.DROPBUS_DISCORD_WEBHOOK_URL || "";
const SLACK_URL = process.env.DROPBUS_SLACK_WEBHOOK_URL || "";

if (!NTFY_URL && !DISCORD_URL && !SLACK_URL) {
  console.error("Set at least one of DROPBUS_NTFY_URL, DROPBUS_DISCORD_WEBHOOK_URL, or DROPBUS_SLACK_WEBHOOK_URL.");
  process.exit(1);
}

const configPath = process.env.DROPBUS_CONFIG || path.join(ROOT, "dropbus.config.json");
const fallbackConfigPath = path.join(ROOT, "dropbus.config.example.json");
const cfg = JSON.parse(fs.readFileSync(fs.existsSync(configPath) ? configPath : fallbackConfigPath, "utf8"));
const SPOOL = path.resolve(ROOT, process.env.DROPBUS_SPOOL_DIR || cfg.spool_dir || "./spool");

const REVIEW_DIR = path.join(SPOOL, "review");
const OUTBOX_DIR = path.join(SPOOL, "outbox");
fs.mkdirSync(REVIEW_DIR, { recursive: true });
fs.mkdirSync(OUTBOX_DIR, { recursive: true });

const listJson = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const readJsonSafe = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };

const seenReview = new Set(listJson(REVIEW_DIR));
const seenOutbox = new Set(listJson(OUTBOX_DIR));

async function notify(title, message) {
  const tasks = [];
  if (NTFY_URL) {
    tasks.push(fetch(NTFY_URL, {
      method: "POST",
      headers: { Title: title },
      body: message
    }));
  }
  if (DISCORD_URL) {
    tasks.push(fetch(DISCORD_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: `**${title}**\n${message}` })
    }));
  }
  if (SLACK_URL) {
    tasks.push(fetch(SLACK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `*${title}*\n${message}` })
    }));
  }
  await Promise.allSettled(tasks);
}

async function tick() {
  for (const f of listJson(REVIEW_DIR)) {
    if (seenReview.has(f)) continue;
    seenReview.add(f);
    const job = readJsonSafe(path.join(REVIEW_DIR, f)) || {};
    await notify("DropBus Tier-2 Review", `Job ${job.job_id || f} quarantined: ${job.quarantine_reason || "approval required"}`);
  }
  for (const f of listJson(OUTBOX_DIR)) {
    if (seenOutbox.has(f)) continue;
    seenOutbox.add(f);
    const res = readJsonSafe(path.join(OUTBOX_DIR, f)) || {};
    await notify(`DropBus ${res.status || "DONE"}`, `Job ${res.job_id || f} (${res.lane || "script"}) exited with code ${res.exit_code ?? "?"}`);
  }
}

console.log(`DropBus webhook notifier watching ${SPOOL}`);
setInterval(tick, 3000);

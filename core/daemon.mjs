#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  consumeLocalApproval,
  evaluateTierPolicy,
  recordLocalApproval,
  stripUntrustedApprovalFields
} from "./security.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const configPath = process.env.DROPBUS_CONFIG || path.join(ROOT, "dropbus.config.json");
const fallbackConfigPath = path.join(ROOT, "dropbus.config.example.json");
const cfg = JSON.parse(fs.readFileSync(fs.existsSync(configPath) ? configPath : fallbackConfigPath, "utf8"));

const SPOOL = path.resolve(ROOT, process.env.DROPBUS_SPOOL_DIR || cfg.spool_dir || "./spool");
const DIRS = {
  inbox: path.join(SPOOL, "inbox"),
  active: path.join(SPOOL, "active"),
  review: path.join(SPOOL, "review"),
  outbox: path.join(SPOOL, "outbox"),
  state: path.join(SPOOL, "state"),
  artifacts: path.join(SPOOL, "artifacts"),
  dismissed: path.join(SPOOL, "dismissed")
};

for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });

const LOCK_FILE = path.join(DIRS.state, "daemon.lock");
const HEARTBEAT_FILE = path.join(DIRS.state, "heartbeat.json");
const LIVE_STATUS_FILE = path.join(DIRS.state, "live_status.json");
const UI_PORT = Number(process.env.DROPBUS_UI_PORT || cfg.ui_port || 4173);
const UI_TOKEN = crypto.randomBytes(24).toString("hex");

const laneBusy = { script: false, llm: false };
const liveStatus = { jobs: {}, updated_at: new Date().toISOString() };

function writeJson(filePath, obj) {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, filePath);
}

function listJson(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
}

function readJsonSafe(filePath) {
  try { return JSON.parse(fs.readFileSync(filePath, "utf8")); } catch { return null; }
}

function updateHeartbeat() {
  writeJson(HEARTBEAT_FILE, {
    service: "dropbus",
    version: "0.4.0",
    machine: cfg.machine_label || os.hostname(),
    pid: process.pid,
    lanes: laneBusy,
    counts: {
      inbox: listJson(DIRS.inbox).length,
      active: listJson(DIRS.active).length,
      review: listJson(DIRS.review).length,
      outbox: listJson(DIRS.outbox).length
    },
    updated_at: new Date().toISOString()
  });
}

function resolveWorkspace(name) {
  const map = cfg.workspaces || { default: "." };
  const target = map[name || "default"] || map.default || ".";
  const resolved = path.resolve(ROOT, target);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

function evaluateAssertions(assertions) {
  if (!assertions) return { ok: true, checks: [] };
  const checks = [];
  let primaryJson = null;

  for (const rel of assertions.file_exists || []) {
    const safeName = path.basename(String(rel));
    const full = path.resolve(DIRS.artifacts, safeName);
    const inBounds = full.startsWith(path.resolve(DIRS.artifacts) + path.sep);
    const exists = inBounds && fs.existsSync(full);
    checks.push({ type: "file_exists", target: safeName, ok: exists });
    if (exists && !primaryJson && safeName.endsWith(".json")) {
      primaryJson = readJsonSafe(full);
    }
  }

  for (const [k, expected] of Object.entries(assertions.json_equals || {})) {
    const actual = primaryJson ? primaryJson[k] : undefined;
    checks.push({ type: "json_equals", key: k, expected, actual, ok: actual === expected });
  }
  for (const [k, limit] of Object.entries(assertions.json_lte || {})) {
    const actual = primaryJson ? primaryJson[k] : undefined;
    checks.push({ type: "json_lte", key: k, limit, actual, ok: typeof actual === "number" && actual <= limit });
  }
  for (const [k, limit] of Object.entries(assertions.json_gte || {})) {
    const actual = primaryJson ? primaryJson[k] : undefined;
    checks.push({ type: "json_gte", key: k, limit, actual, ok: typeof actual === "number" && actual >= limit });
  }

  return { ok: checks.every((c) => c.ok), checks };
}

async function runJob(filename) {
  const inboxPath = path.join(DIRS.inbox, filename);
  const rawJob = readJsonSafe(inboxPath);
  if (!rawJob || !rawJob.job_id) return;

  // Never trust approval flags supplied inside the untrusted synced inbox folder.
  const job = stripUntrustedApprovalFields(rawJob);
  const policy = evaluateTierPolicy(job, cfg);

  if (policy.effectiveTier >= 2) {
    const approvedLocally = consumeLocalApproval(job);
    if (!approvedLocally) {
      if (typeof rawJob.tier === "number" && rawJob.tier < 2) {
        job.escalated_from_tier = rawJob.tier;
      }
      job.tier = 2;
      job.quarantine_reason = policy.reason || "Tier-2 approval required";
      job.quarantined_at = new Date().toISOString();
      writeJson(path.join(DIRS.review, filename), job);
      fs.unlinkSync(inboxPath);
      updateHeartbeat();
      return;
    }
  }

  const lane = job.lane === "llm" ? "llm" : "script";
  if (laneBusy[lane]) return;

  laneBusy[lane] = true;
  const activePath = path.join(DIRS.active, filename);
  fs.renameSync(inboxPath, activePath);

  let cmd = job.cmd;
  let args = Array.isArray(job.args) ? [...job.args] : [];
  if (lane === "llm") {
    const adapter = (cfg.runners || {})[job.runner];
    if (!adapter) {
      finishJob(job, activePath, lane, { exitCode: 1, stderr: `Unknown runner: ${job.runner}`, stdout: "", timedOut: false });
      return;
    }
    cmd = adapter.cmd;
    args = (adapter.args || []).map((a) => a.replace("{{PROMPT}}", job.prompt || ""));
  }

  const cwd = resolveWorkspace(job.workspace);
  const timeoutMs = Number(job.timeout_ms || 120000);
  const tail = [];
  let stdout = "";
  let stderr = "";
  let timedOut = false;

  const setLive = (state) => {
    liveStatus.jobs[job.job_id] = {
      job_id: job.job_id,
      lane,
      state,
      last_lines: tail.slice(-8),
      updated_at: new Date().toISOString()
    };
    liveStatus.updated_at = new Date().toISOString();
    writeJson(LIVE_STATUS_FILE, liveStatus);
  };

  setLive("RUNNING");
  updateHeartbeat();

  const child = spawn(cmd, args, {
    cwd,
    shell: false,
    env: { ...process.env, DROPBUS_SPOOL: SPOOL, DROPBUS_ARTIFACTS: DIRS.artifacts }
  });

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, timeoutMs);

  const pushLines = (chunk) => {
    for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) tail.push(line);
    setLive("RUNNING");
  };

  child.stdout.on("data", (d) => { stdout += d; pushLines(d); });
  child.stderr.on("data", (d) => { stderr += d; pushLines(d); });

  child.on("close", (code) => {
    clearTimeout(timer);
    finishJob(job, activePath, lane, { exitCode: timedOut ? 124 : (code ?? 1), stdout, stderr, timedOut });
  });

  child.on("error", (err) => {
    clearTimeout(timer);
    finishJob(job, activePath, lane, { exitCode: 1, stdout, stderr: String(err), timedOut: false });
  });
}

function finishJob(job, activePath, lane, run) {
  const assertions = evaluateAssertions(job.verify_assertions);
  const passed = run.exitCode === 0 && !run.timedOut && assertions.ok;
  const result = {
    job_id: job.job_id,
    lane,
    tier: job.tier,
    status: passed ? "PASS" : "FAIL",
    exit_code: run.exitCode,
    timed_out: run.timedOut,
    assertions,
    stdout_tail: run.stdout.slice(-2000),
    stderr_tail: run.stderr.slice(-2000),
    finished_at: new Date().toISOString()
  };

  writeJson(path.join(DIRS.outbox, `${job.job_id}_result.json`), result);
  if (fs.existsSync(activePath)) fs.unlinkSync(activePath);

  liveStatus.jobs[job.job_id] = {
    job_id: job.job_id,
    lane,
    state: result.status,
    last_lines: (run.stdout || run.stderr).split(/\r?\n/).filter(Boolean).slice(-8),
    updated_at: result.finished_at
  };
  writeJson(LIVE_STATUS_FILE, liveStatus);

  laneBusy[lane] = false;
  updateHeartbeat();
}

function poll() {
  for (const f of listJson(DIRS.inbox)) {
    runJob(f);
  }
  updateHeartbeat();
}

function isAuthorizedPost(req) {
  const token = String(req.headers["x-dropbus-token"] || "");
  if (token !== UI_TOKEN) return false;
  const origin = req.headers.origin;
  if (origin) {
    const allowed = new Set([`http://127.0.0.1:${UI_PORT}`, `http://localhost:${UI_PORT}`]);
    if (!allowed.has(origin)) return false;
  }
  return true;
}

function startUiServer() {
  const uiHtmlPath = path.join(ROOT, "web-ui", "index.html");
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${UI_PORT}`);

    if (req.method === "GET" && url.pathname === "/") {
      const html = fs.readFileSync(uiHtmlPath, "utf8").replace(
        "</head>",
        `<meta name="dropbus-token" content="${UI_TOKEN}">\n</head>`
      );
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/state") {
      const readDir = (d) => listJson(d).map((f) => ({ file: f, data: readJsonSafe(path.join(d, f)) }));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        heartbeat: readJsonSafe(HEARTBEAT_FILE),
        live_status: readJsonSafe(LIVE_STATUS_FILE),
        inbox: readDir(DIRS.inbox),
        active: readDir(DIRS.active),
        review: readDir(DIRS.review),
        outbox: readDir(DIRS.outbox).slice(-20).reverse()
      }));
      return;
    }

    if (req.method === "POST" && (url.pathname === "/api/approve" || url.pathname === "/api/dismiss" || url.pathname === "/api/enqueue")) {
      if (!isAuthorizedPost(req)) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Forbidden: missing or invalid DropBus UI token or origin" }));
        return;
      }

      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const payload = JSON.parse(body || "{}");
          if (url.pathname === "/api/approve") {
            const safe = path.basename(payload.file || "");
            const src = path.join(DIRS.review, safe);
            const job = readJsonSafe(src);
            if (!job) throw new Error("Job not found in review");
            recordLocalApproval(job, "web-ui");
            writeJson(path.join(DIRS.inbox, safe), stripUntrustedApprovalFields(job));
            fs.unlinkSync(src);
            poll();
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, approved: safe }));
            return;
          }
          if (url.pathname === "/api/dismiss") {
            const safe = path.basename(payload.file || "");
            const src = path.join(DIRS.review, safe);
            if (!fs.existsSync(src)) throw new Error("Job not found in review");
            fs.renameSync(src, path.join(DIRS.dismissed, safe));
            updateHeartbeat();
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, dismissed: safe }));
            return;
          }
          if (url.pathname === "/api/enqueue") {
            if (!payload.job_id || !/^[a-zA-Z0-9_-]{3,80}$/.test(payload.job_id)) throw new Error("Invalid job_id");
            const clean = stripUntrustedApprovalFields(payload);
            writeJson(path.join(DIRS.inbox, `${clean.job_id}.json`), clean);
            poll();
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, queued: clean.job_id }));
            return;
          }
        } catch (err) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  server.listen(UI_PORT, "127.0.0.1", () => {
    console.log(`[DropBus] Daemon online | Spool: ${SPOOL} | Web Orchestrator: http://127.0.0.1:${UI_PORT}`);
  });
}

fs.writeFileSync(LOCK_FILE, String(process.pid));
process.on("SIGINT", () => { try { fs.unlinkSync(LOCK_FILE); } catch {} process.exit(0); });
process.on("SIGTERM", () => { try { fs.unlinkSync(LOCK_FILE); } catch {} process.exit(0); });

startUiServer();
poll();
setInterval(poll, Number(cfg.poll_interval_ms || 2000));

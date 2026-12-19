#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dropbus-smoke-"));
const spoolDir = path.join(tmpDir, "spool");
const uiPort = 43173;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForFile(filePath, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await sleep(200);
  }
  return false;
}

async function main() {
  const daemon = spawn(process.execPath, [path.join(ROOT, "core/daemon.mjs")], {
    cwd: ROOT,
    env: {
      ...process.env,
      DROPBUS_SPOOL_DIR: spoolDir,
      DROPBUS_UI_PORT: String(uiPort)
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    const hbOk = await waitForFile(path.join(spoolDir, "state/heartbeat.json"), 8000);
    if (!hbOk) throw new Error("Daemon did not write heartbeat.json");

    // 1. Check Web Orchestrator UI HTTP 200
    const uiRes = await fetch(`http://127.0.0.1:${uiPort}/`);
    if (uiRes.status !== 200) throw new Error(`Expected UI 200, got ${uiRes.status}`);

    // 2. Queue Tier-1 script job with JSON assertion
    const t1 = {
      job_id: "smoke_t1",
      lane: "script",
      tier: 1,
      workspace: "default",
      cmd: process.execPath,
      args: [
        "-e",
        "const fs=require('fs'),p=require('path');fs.writeFileSync(path.join(process.env.DROPBUS_ARTIFACTS,'smoke_t1.json'),JSON.stringify({ok:true,errors:0}));console.log('t1 done');"
      ],
      verify_assertions: {
        file_exists: ["smoke_t1.json"],
        json_equals: { ok: true },
        json_lte: { errors: 0 }
      }
    };
    fs.writeFileSync(path.join(spoolDir, "inbox/smoke_t1.json"), JSON.stringify(t1, null, 2));

    const t1Out = path.join(spoolDir, "outbox/smoke_t1_result.json");
    if (!(await waitForFile(t1Out, 10000))) throw new Error("Tier-1 job did not finish");
    const t1Result = JSON.parse(fs.readFileSync(t1Out, "utf8"));
    if (t1Result.status !== "PASS") throw new Error(`Tier-1 expected PASS, got ${t1Result.status}`);

    // 3. Queue Tier-2 job -> verify immediate quarantine in review/
    const t2 = {
      job_id: "smoke_t2",
      lane: "script",
      tier: 2,
      workspace: "default",
      cmd: process.execPath,
      args: ["-e", "console.log('approved tier2 ok');"]
    };
    fs.writeFileSync(path.join(spoolDir, "inbox/smoke_t2.json"), JSON.stringify(t2, null, 2));

    const t2Review = path.join(spoolDir, "review/smoke_t2.json");
    if (!(await waitForFile(t2Review, 8000))) throw new Error("Tier-2 job was not quarantined");

    // 4. Approve Tier-2 job via Web Orchestrator API
    const approveRes = await fetch(`http://127.0.0.1:${uiPort}/api/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file: "smoke_t2.json" })
    });
    if (approveRes.status !== 200) throw new Error(`Approve API failed: ${approveRes.status}`);

    const t2Out = path.join(spoolDir, "outbox/smoke_t2_result.json");
    if (!(await waitForFile(t2Out, 10000))) throw new Error("Approved Tier-2 job did not finish");
    const t2Result = JSON.parse(fs.readFileSync(t2Out, "utf8"));
    if (t2Result.status !== "PASS") throw new Error(`Tier-2 expected PASS, got ${t2Result.status}`);

    console.log("SMOKE TEST PASSED: UI 200, Tier-1 assertions PASS, Tier-2 quarantine + Web UI approve PASS.");
  } finally {
    daemon.kill("SIGTERM");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("SMOKE TEST FAILED:", err.message);
  process.exit(1);
});

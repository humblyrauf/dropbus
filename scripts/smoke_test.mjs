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
const approvalsFile = path.join(tmpDir, "local-approvals.json");
const uiPort = 43173;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForFile(filePath, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await sleep(150);
  }
  return false;
}

async function main() {
  const daemon = spawn(process.execPath, [path.join(ROOT, "core/daemon.mjs")], {
    cwd: ROOT,
    env: {
      ...process.env,
      DROPBUS_SPOOL_DIR: spoolDir,
      DROPBUS_APPROVALS_FILE: approvalsFile,
      DROPBUS_UI_PORT: String(uiPort)
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    const hbOk = await waitForFile(path.join(spoolDir, "state/heartbeat.json"), 8000);
    if (!hbOk) throw new Error("Daemon did not write heartbeat.json");

    // 1. Check Web Orchestrator UI HTTP 200 and extract per-boot CSRF token
    const uiRes = await fetch(`http://127.0.0.1:${uiPort}/`);
    if (uiRes.status !== 200) throw new Error(`Expected UI 200, got ${uiRes.status}`);
    const uiHtml = await uiRes.text();
    const tokenMatch = uiHtml.match(/<meta name="dropbus-token" content="([a-f0-9]+)">/);
    if (!tokenMatch) throw new Error("Missing dropbus-token meta tag in Web Orchestrator HTML");
    const uiToken = tokenMatch[1];

    // 2. Queue Tier-1 script job with JSON assertions
    const t1 = {
      job_id: "smoke_t1",
      lane: "script",
      tier: 1,
      workspace: "default",
      cmd: process.execPath,
      args: [
        "-e",
        "const fs=require('fs'),p=require('path');fs.writeFileSync(p.join(process.env.DROPBUS_ARTIFACTS,'smoke_t1.json'),JSON.stringify({ok:true,errors:0}));console.log('t1 done');"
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

    // 3. Adversarial Test A: Forged approved_by_user=true inside inbox/ MUST still quarantine
    const forged = {
      job_id: "adv_forged_approve",
      lane: "script",
      tier: 2,
      approved_by_user: true,
      workspace: "default",
      cmd: process.execPath,
      args: ["-e", "console.log('should not auto-run');"]
    };
    fs.writeFileSync(path.join(spoolDir, "inbox/adv_forged_approve.json"), JSON.stringify(forged, null, 2));
    if (!(await waitForFile(path.join(spoolDir, "review/adv_forged_approve.json"), 8000))) {
      throw new Error("SECURITY FAIL: Forged approved_by_user=true bypassed quarantine");
    }

    // 4. Adversarial Test B: Unlisted command labeled tier=1 MUST auto-escalate to review/
    const unlisted = {
      job_id: "adv_unlisted_cmd",
      lane: "script",
      tier: 1,
      workspace: "default",
      cmd: "curl",
      args: ["https://example.com"]
    };
    fs.writeFileSync(path.join(spoolDir, "inbox/adv_unlisted_cmd.json"), JSON.stringify(unlisted, null, 2));
    if (!(await waitForFile(path.join(spoolDir, "review/adv_unlisted_cmd.json"), 8000))) {
      throw new Error("SECURITY FAIL: Unlisted Tier-1 command was not auto-escalated");
    }

    // 5. Adversarial Test C: Destructive regex (rmSync) labeled tier=1 MUST quarantine
    const destructive = {
      job_id: "adv_rmsync_evasion",
      lane: "script",
      tier: 1,
      workspace: "default",
      cmd: process.execPath,
      args: ["-e", "require('fs').rmSync('nope')"]
    };
    fs.writeFileSync(path.join(spoolDir, "inbox/adv_rmsync_evasion.json"), JSON.stringify(destructive, null, 2));
    if (!(await waitForFile(path.join(spoolDir, "review/adv_rmsync_evasion.json"), 8000))) {
      throw new Error("SECURITY FAIL: rmSync evasion labeled Tier-1 bypassed quarantine");
    }

    // 6. Adversarial Test D: POST /api/approve WITHOUT X-DropBus-Token MUST return 403
    const unauthRes = await fetch(`http://127.0.0.1:${uiPort}/api/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file: "adv_forged_approve.json" })
    });
    if (unauthRes.status !== 403) {
      throw new Error(`SECURITY FAIL: Expected 403 without token, got ${unauthRes.status}`);
    }

    // 7. Legitimate Approval WITH X-DropBus-Token -> local hash-bound approval succeeds
    const approveRes = await fetch(`http://127.0.0.1:${uiPort}/api/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-DropBus-Token": uiToken
      },
      body: JSON.stringify({ file: "adv_forged_approve.json" })
    });
    if (approveRes.status !== 200) throw new Error(`Approve API failed: ${approveRes.status}`);

    const t2Out = path.join(spoolDir, "outbox/adv_forged_approve_result.json");
    if (!(await waitForFile(t2Out, 10000))) throw new Error("Approved Tier-2 job did not finish");
    const t2Result = JSON.parse(fs.readFileSync(t2Out, "utf8"));
    if (t2Result.status !== "PASS") throw new Error(`Tier-2 expected PASS, got ${t2Result.status}`);

    console.log("SMOKE TEST PASSED: UI 200, Tier-1 PASS, forged self-approval BLOCKED, Tier-1 downgrade ESCALATED, rmSync BLOCKED, CSRF 403, local hash-bound approve PASS.");
  } finally {
    daemon.kill("SIGTERM");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("SMOKE TEST FAILED:", err.message);
  process.exit(1);
});

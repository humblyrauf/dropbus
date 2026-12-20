import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

export const DEFAULT_TIER0_ALLOWED_CMDS = [
  "git",
  "ls",
  "dir",
  "pwd",
  "whoami",
  "uname",
  "hostname",
  "cat",
  "head",
  "tail",
  "wc"
];

export const DEFAULT_TIER0_GIT_SUBCMDS = [
  "status",
  "diff",
  "log",
  "branch",
  "rev-parse",
  "show"
];

export const DEFAULT_TIER1_ALLOWED_CMDS = [
  "node",
  "python",
  "python3",
  "npm",
  "npx",
  "pytest",
  "ffmpeg",
  "ffprobe",
  "git"
];

export const DEFAULT_BLOCKED_REGEXES = [
  "\\brm\\s+-[a-z]*[rf]",
  "\\bshutil\\.rmtree\\b",
  "\\brmSync\\b",
  "\\bunlinkSync\\b",
  "\\bdel\\s+/[a-z]*[sqf]",
  "\\brmdir\\s+/[a-z]*s",
  "\\bgit\\s+push\\b",
  "--force\\b",
  "\\bdrop\\s+table\\b",
  "\\btruncate\\s+table\\b",
  "publish\\s+--production",
  "\\b(curl|wget)\\b.*\\|\\s*(sh|bash|pwsh|powershell)",
  "\\bformat\\s+[a-z]:"
];

export function getApprovalsPath() {
  if (process.env.DROPBUS_APPROVALS_FILE) {
    return path.resolve(process.env.DROPBUS_APPROVALS_FILE);
  }
  return path.join(os.homedir(), ".dropbus", "approvals.json");
}

function stableClone(val) {
  if (Array.isArray(val)) return val.map(stableClone);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = stableClone(val[k]);
    }
    return out;
  }
  return val;
}

export function stripUntrustedApprovalFields(job) {
  const clean = { ...job };
  delete clean.approved_by_user;
  delete clean.approved_at;
  delete clean.approved_via;
  delete clean.quarantine_reason;
  delete clean.quarantined_at;
  delete clean.escalated_from_tier;
  return clean;
}

export function hashJobPayload(job) {
  const canonical = stableClone(stripUntrustedApprovalFields(job));
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

function readLedger() {
  const filePath = getApprovalsPath();
  try {
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, "utf8")) || {};
  } catch {
    return {};
  }
}

function writeLedger(ledger) {
  const filePath = getApprovalsPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

export function recordLocalApproval(job, via = "web-ui") {
  const ledger = readLedger();
  const hash = hashJobPayload(job);
  ledger[job.job_id] = {
    sha256: hash,
    via,
    approved_at: new Date().toISOString()
  };
  writeLedger(ledger);
  return hash;
}

export function consumeLocalApproval(job) {
  const ledger = readLedger();
  const entry = ledger[job.job_id];
  if (!entry) return false;
  const expected = hashJobPayload(job);
  if (entry.sha256 !== expected) return false;
  delete ledger[job.job_id];
  writeLedger(ledger);
  return true;
}

export function normalizeCmdBase(cmd) {
  return path.basename(String(cmd || "").trim()).toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/i, "");
}

export function evaluateTierPolicy(job, cfg) {
  const rawTier = typeof job.tier === "number" ? job.tier : 2;
  const haystack = `${job.cmd || ""} ${(job.args || []).join(" ")} ${job.prompt || ""}`;

  // 1. Check config substring patterns + built-in regex patterns
  for (const p of cfg.tier2_blocked_patterns || []) {
    if (haystack.toLowerCase().includes(String(p).toLowerCase())) {
      return { effectiveTier: 2, reason: `Matched blocked pattern: ${p}` };
    }
  }
  for (const rxSrc of DEFAULT_BLOCKED_REGEXES) {
    const rx = new RegExp(rxSrc, "i");
    if (rx.test(haystack)) {
      return { effectiveTier: 2, reason: `Matched safety rule: ${rxSrc}` };
    }
  }

  // 2. Explicit or missing Tier 2+
  if (rawTier >= 2) {
    return { effectiveTier: 2, reason: "Tier-2 approval required" };
  }

  // 3. Script lane allowlist enforcement for Tier 0 and Tier 1
  if (job.lane !== "llm") {
    const cmdBase = normalizeCmdBase(job.cmd);
    if (!cmdBase) {
      return { effectiveTier: 2, reason: "Missing command in script lane" };
    }

    if (rawTier === 0) {
      const allowed0 = (cfg.tier0_allowed_cmds || DEFAULT_TIER0_ALLOWED_CMDS).map((c) => normalizeCmdBase(c));
      if (!allowed0.includes(cmdBase)) {
        return { effectiveTier: 2, reason: `Auto-escalated from Tier 0: '${cmdBase}' not in tier0_allowed_cmds` };
      }
      if (cmdBase === "git") {
        const sub = String((job.args || [])[0] || "").toLowerCase();
        if (!DEFAULT_TIER0_GIT_SUBCMDS.includes(sub)) {
          return { effectiveTier: 2, reason: `Auto-escalated from Tier 0: 'git ${sub}' is not read-only` };
        }
      }
      return { effectiveTier: 0, reason: null };
    }

    const allowed1 = (cfg.tier1_allowed_cmds || DEFAULT_TIER1_ALLOWED_CMDS).map((c) => normalizeCmdBase(c));
    if (!allowed1.includes(cmdBase)) {
      return { effectiveTier: 2, reason: `Auto-escalated from Tier 1: '${cmdBase}' not in tier1_allowed_cmds` };
    }
  }

  return { effectiveTier: rawTier, reason: null };
}

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const FORBIDDEN = [
  { name: "Windows Drive Path", regex: /\b[A-Z]:\\\\/ },
  { name: "Email Address", regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/ },
  { name: "Google Drive File ID URL", regex: /drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]{20,}/ },
  { name: "Private Secret Key", regex: /(sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/ }
];

const IGNORE_DIRS = new Set(["node_modules", ".git", "spool"]);
const hits = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    if (entry.name === "leak_guard.mjs") continue;
    const content = fs.readFileSync(full, "utf8");
    for (const rule of FORBIDDEN) {
      if (rule.regex.test(content)) {
        hits.push({ file: path.relative(ROOT, full), rule: rule.name });
      }
    }
  }
}

walk(ROOT);
if (hits.length > 0) {
  console.error("LEAK GUARD FAILED:", JSON.stringify(hits, null, 2));
  process.exit(1);
}
console.log("LEAK GUARD PASSED: 0 private paths, emails, Drive IDs, or secrets found.");

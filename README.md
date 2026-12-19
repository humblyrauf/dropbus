# DropBus

**Zero-tunnel, sleep-safe, dual-lane async folder bus bridging any Web AI client to local models, CLIs, and scripts, complete with a built-in Web Orchestrator.**

Most web-to-local AI bridges rely on live HTTPS tunnels, open ports, or browser extensions that break the moment your laptop sleeps or your tab closes. **DropBus** uses any cloud-synced folder (Google Drive, Dropbox, OneDrive, iCloud, or Syncthing) as a durable message bus.

Any Web AI client (Gemini, Claude, ChatGPT) can drop a structured JSON job into `spool/inbox/` from your phone or desktop. Your local machine picks it up whenever it is awake, runs it on the right lane, verifies assertions, and writes the result back to `spool/outbox/`.

## Why DropBus?

- **Zero Tunnels & Zero Open Ports:** No Cloudflare tunnels, no Ngrok, no WebSocket attack surface. Uses your existing cloud-synced folder.
- **Survives Sleep & Offline Windows:** Queue jobs from your phone while your workstation is asleep; execution starts automatically on wake.
- **Dual-Lane Execution:**
  - `script` lane (0 LLM tokens): Deterministic Python, Node, Bash, FFmpeg, or Playwright jobs.
  - `llm` lane: Pluggable adapters for `ollama`, `claude`, `codex`, `gemini`, `opencode`, or any local CLI.
- **3-Tier Safety Gate & Approval Stamp:** `tier: 0` (read-only) and `tier: 1` (safe local work) run automatically. `tier: 2` (or jobs matching risky patterns) quarantine in `spool/review/` until you click **Approve** in the Web Orchestrator.
- **Declarative Assertions:** Verify `file_exists`, `json_equals`, `json_lte`, and `json_gte` before marking a job `PASS`.
- **Zero Dependencies:** Pure Node.js 18+ standard library. No Docker, no Postgres, no Redis.

## Architecture

```
Web AI (Gemini / Claude / ChatGPT)        Local Workstation (DropBus Daemon)
           |                                             |
   Writes job.json to                           Polls spool/inbox/
   Synced Cloud Folder ───────────────────────> Enforces 3-Tier Safety Gate
   (Drive / Dropbox / Syncthing)                 |-> Tier 2? -> spool/review/
           ^                                     |   (Web UI Approve Stamp)
           |                                     |-> Lane A: script (0 tokens)
   Reads result.json <────────────────────────── |-> Lane B: llm (Ollama/CLI)
   from spool/outbox/                            +-> Runs verify_assertions
```

## 5-Minute Quickstart

1. **Clone and configure:**
   ```bash
   git clone https://github.com/humblyrauf/dropbus.git
   cd dropbus
   cp dropbus.config.example.json dropbus.config.json
   ```
2. **Point `spool_dir`** in `dropbus.config.json` to any synced folder (e.g., `~/Google Drive/DropBus/spool`, `~/Dropbox/DropBus/spool`, or `./spool` for local testing).
3. **Start the daemon + Web Orchestrator:**
   ```bash
   npm start
   ```
4. **Open the Orchestrator:** Visit `http://127.0.0.1:4173` to monitor queues, inspect live logs, compose jobs, or approve Tier-2 tasks.
5. **Connect your Web AI:** Paste `client-bridge/SYSTEM_PROMPT.md` into your Gemini, Claude, or ChatGPT project instructions.

## Folder Contract (`spool/`)

| Folder | Role |
| :--- | :--- |
| `spool/inbox/` | New JSON jobs dropped by your Web AI or Web UI |
| `spool/active/` | Currently executing jobs (locked per lane) |
| `spool/review/` | Tier-2 jobs awaiting human approval (`approved_by_user: true`) |
| `spool/outbox/` | Completed job results, exit codes, and assertion reports |
| `spool/state/` | `live_status.json` and `heartbeat.json` telemetry |
| `spool/artifacts/` | Outputs written by jobs for your Web AI to inspect |

## Privacy & Leak Guard

Run `npm run check:privacy` before committing to ensure no absolute local paths, emails, or tokens ever enter the repository.

## License

MIT

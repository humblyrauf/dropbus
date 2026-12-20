<p align="center">
  <img src="docs/assets/logo.svg" alt="DropBus Logo" width="84" />
</p>

# DropBus

[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#architecture)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/humblyrauf/dropbus/actions/workflows/ci.yml/badge.svg)](https://github.com/humblyrauf/dropbus/actions/workflows/ci.yml)

**A zero-tunnel, sleep-safe, dual-lane async folder bus that bridges any Web AI client (Gemini, ChatGPT, Claude) to your local models, CLIs, and scripts, built to run effortlessly on an everyday laptop, mini-PC, or small setup.**

Connect your Web AI client to a synced folder (Google Drive, Syncthing, Dropbox, or OneDrive). Your AI drops JSON jobs into `spool/inbox/`, DropBus executes them on your machine using two isolated lanes (`script` and `llm`), quarantines risky actions behind a human approval gate, verifies output artifacts with deterministic assertions, and lets you monitor or approve runs from the built-in Web Orchestrator or from your phone via Telegram, ntfy.sh, Discord, or Slack.

![DropBus Web Orchestrator](docs/assets/orchestrator-preview.png)

---

## Why DropBus?

Most Web-to-Local AI bridges require a fragile browser extension, a live ngrok/Cloudflare tunnel, or an always-on server running Docker. If your laptop goes to sleep or your Wi-Fi drops, your job dies.

| Feature | DropBus | Browser MCP Bridges | Cloud Tunnel Agents | Heavy Orchestrators |
| :--- | :--- | :--- | :--- | :--- |
| **Runs on a regular laptop / Pi** | Yes (`< 35 MB` RAM, 0 deps) | Medium (browser tab open) | Medium (daemon + tunnel) | Heavy (Docker / DB) |
| **Survives laptop sleep & Wi-Fi drops** | Yes (folder spool queue) | No (session breaks) | No (tunnel drops) | Partial |
| **Open ports / tunnels required** | None | None | Yes | Usually |
| **Dual-lane (`script` + `llm`)** | Yes (0-token script lane) | No | Rare | Yes |
| **Human Tier-2 Approval Gate** | Built-in (Web UI + Telegram) | Manual prompt clicks | Rare | Varies |
| **Mobile intake & push alerts** | Telegram, ntfy, Discord, Slack | No | Paid plans | Plugin needed |

---

## Built for Laptops & Small Setups

You do not need a rack server, a GPU cluster, or a 24/7 VPS to run local AI automation:

* **Tiny footprint:** Pure Node.js (`>= 18`), zero `npm` dependencies, zero database, and `< 35 MB` idle memory.
* **Lid-close & reboot resilient:** Queue a batch of jobs from your Web AI client while away from your desk. When you open your laptop lid later, your cloud sync folder drops the files into `spool/inbox/` and DropBus picks them up automatically.
* **Zero-token `script` lane:** Run Python, Node, FFmpeg, Playwright, or shell automation directly without burning local LLM RAM or cloud API credits.
* **Small-model friendly `llm` lane:** Plug in lightweight local Ollama models (`qwen2.5-coder:7b`, `llama3.2:3b`) or CLI agents (`claude`, `codex`, `gemini`) when reasoning is actually needed.

See [`docs/LAPTOP_AND_SMALL_SETUP.md`](docs/LAPTOP_AND_SMALL_SETUP.md) for Windows Task Scheduler, macOS `launchd`, and Linux `systemd` background setup guides.

---

## Quickstart (3 Steps)

### 1. Start DropBus & Point It at a Synced Folder

```bash
# Clone the repo (zero npm install needed)
git clone https://github.com/humblyrauf/dropbus.git
cd dropbus

# Create your local config
cp dropbus.config.example.json dropbus.config.json
```

Open `dropbus.config.json` and point `spool_dir` at a folder synced with your Web AI client (for example, `My Drive/DropBus/spool` via Google Drive for Desktop, or Dropbox, OneDrive, or Syncthing; see [`docs/TRANSPORT_SETUP.md`](docs/TRANSPORT_SETUP.md)). Leave it as `./spool` if you only want a local-only test first.

Start the daemon and built-in Web Orchestrator:

```bash
npm start
```

DropBus immediately creates the `spool/` queue folders and writes `spool/state/heartbeat.json` so your Web AI client can verify your machine is online.

### 2. Connect Your Web AI Client (Gemini, Claude, or ChatGPT)

Give your Web AI client the bridge instructions in [`client-bridge/SYSTEM_PROMPT.md`](client-bridge/SYSTEM_PROMPT.md) (paste it into a Gemini Gem, Claude Project, or ChatGPT Custom Instructions, or share this repo directly) along with your synced `spool/` folder path.

Then send your first prompt to the Web AI:

> *"Check `spool/state/heartbeat.json` to confirm my local machine is online, then dispatch a safe Tier-1 test job to `spool/inbox/` and read the verified result from `spool/outbox/`."*

See [`docs/CLIENT_SETUP.md`](docs/CLIENT_SETUP.md) for client-specific tips.

### 3. Watch & Approve Runs in the Web Orchestrator

Open **`http://127.0.0.1:4173`** in your browser to watch AI-dispatched jobs move across the 3-rail Transit Dispatch view, inspect live logs, and approve or dismiss any Tier-2 jobs quarantined in the Safety Bay.

*(Optional offline smoke test without a Web AI client)*:

```bash
cp examples/01_python_script_job.json spool/inbox/
npm test
npm run check:privacy
```

> **Security Note:** DropBus executes local commands on your machine. Treat your synced `spool/` folder like SSH access: never share it with untrusted accounts, never point it at a public folder, and keep the Tier-2 Safety Bay approval gate enabled. See [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md) for the full threat model.

---

## Architecture

![DropBus Architecture](docs/assets/architecture.svg)

---

## Optional Remote Channels (Telegram & Alternatives)

DropBus works completely offline or with a synced folder alone, and also ships with **zero-dependency optional bridges** so you can monitor runs, approve Tier-2 jobs, or capture links from your phone without opening any ports:

* **Telegram Bot (`bridges/telegram_bridge.mjs`):** Uses Telegram long-polling (no webhooks, no tunnels) restricted to your chat ID allowlist. Supports `/status`, `/review`, `/approve <job_id>`, `/dismiss <job_id>`, and `/note <url or idea>` (saved to `spool/notes.jsonl` for your Web AI client).
* **ntfy.sh, Discord & Slack (`bridges/webhook_notify.mjs`):** Instant push notifications whenever a job finishes (`PASS`/`FAIL`) or enters `spool/review/` for approval.
* **Other compatible setups:** Pushover, Gotify, or a serverless Cloudflare Worker email/webhook forwarder for capturing tasks while your laptop is asleep.

See [`docs/REMOTE_CHANNELS.md`](docs/REMOTE_CHANNELS.md) for step-by-step setup instructions and a full comparison.

---

## What You Can Build With DropBus

1. **Overnight Laptop Batch Worker:** Queue media renders (FFmpeg), Playwright QA captures, or data-cleaning scripts from a Web AI chat; let your laptop process them overnight and read structured JSON results in the morning.
2. **Phone-to-Laptop Link & Idea Intake:** Send links or quick voice-transcribed notes to your Telegram bot on the go; DropBus appends them to `spool/notes.jsonl` so your Web AI client can summarize, triage, or act on them next session.
3. **Guarded Production Deploys:** Let an AI draft a deployment or migration job; DropBus automatically quarantines it in `spool/review/` until you tap **Approve** in the Web Orchestrator or reply `/approve <job_id>` on Telegram.
4. **Local-Model Coding Loop:** Route heavy planning to a frontier Web AI and delegate repetitive file edits or test runs to local Ollama (`qwen2.5-coder:7b`) or CLI agents in the `llm` lane.
5. **Deterministic Verification Pipelines:** Attach `verify_assertions` (`file_exists`, `json_equals`, `json_lte`, `json_gte`) to every job so your Web AI client gets machine-checked `PASS`/`FAIL` verdicts instead of guessing from raw logs.

---

## Documentation

* [`docs/LAPTOP_AND_SMALL_SETUP.md`](docs/LAPTOP_AND_SMALL_SETUP.md): Running DropBus on a laptop, mini-PC, or Raspberry Pi (autostart templates, sleep behavior, small-model tips).
* [`docs/REMOTE_CHANNELS.md`](docs/REMOTE_CHANNELS.md): Setting up Telegram, ntfy.sh, Discord, Slack, Pushover/Gotify, or serverless bridges.
* [`docs/CLIENT_SETUP.md`](docs/CLIENT_SETUP.md): Connecting Gemini Web, ChatGPT, or Claude Web using [`client-bridge/SYSTEM_PROMPT.md`](client-bridge/SYSTEM_PROMPT.md).
* [`docs/TRANSPORT_SETUP.md`](docs/TRANSPORT_SETUP.md): Configuring Google Drive, Syncthing, Dropbox, OneDrive, or iCloud as the spool transport.
* [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md): Threat model, Tier-1 vs Tier-2 rules, workspace isolation, and `leak_guard.mjs`.
* [`protocol/job.schema.json`](protocol/job.schema.json): Formal JSON Schema for DropBus job files.

---

## Contributing & Security

* Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a PR. Always run `npm test` and `npm run check:privacy`.
* Report vulnerabilities via [`SECURITY.md`](SECURITY.md).
* Released under the [MIT License](LICENSE).

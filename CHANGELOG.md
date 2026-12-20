# Changelog

All notable changes to DropBus are documented in this file.

## [0.3.0] - 2026-12-20

### Added
* **Redesigned Transit Dispatch UI (`web-ui/index.html`):** Industrial dispatch board with Night Shift Carbon and Daylight Paper themes, 3-rail live SVG transit map (Script rail, Local Model rail, Tier-2 Safety Bay siding), animated miniature bus shuttle, tactile Safety Bay clearance tickets, optional Web Audio relay sound toggle, ruled Dispatch Ledger, Run Inspector, and inline Quick Dispatch composer.
* **Official Logo (`docs/assets/logo.svg`):** Compact hardware-port bus emblem SVG.
* **README Security Callout:** Added prominent local-execution security warning directly under Quickstart.

## [0.2.0] - 2026-12-20

### Added
* **Laptop & Small-Setup Guide (`docs/LAPTOP_AND_SMALL_SETUP.md`):** Hardware footprint guidance, sleep/lid-close behavior, small Ollama model tips, and autostart templates for Windows Task Scheduler, macOS `launchd`, and Linux `systemd`.
* **Optional Zero-Dependency Telegram Bridge (`bridges/telegram_bridge.mjs`):** Long-polling bot (zero open ports) with chat ID allowlist, `/status`, `/review`, `/approve`, `/dismiss`, `/note` (`spool/notes.jsonl`), and automatic push alerts.
* **Optional Zero-Dependency Webhook Notifier (`bridges/webhook_notify.mjs`):** Push alerts for `ntfy.sh`, Discord webhooks, and Slack webhooks.
* **Full Documentation Suite:** Added `docs/REMOTE_CHANNELS.md`, `docs/CLIENT_SETUP.md`, `docs/TRANSPORT_SETUP.md`, and `docs/SECURITY_MODEL.md`.
* **Automated Smoke Test & CI:** Added `scripts/smoke_test.mjs` (`npm test`) and `.github/workflows/ci.yml` testing Node 18, 20, and 22.
* **Community Standards:** Added `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and GitHub issue templates.
* **Leak Guard Hardening:** Extended `scripts/leak_guard.mjs` to detect Telegram bot tokens and Discord/Slack webhook URLs while skipping binary image assets.

## [0.1.0] - 2026-12-19

### Added
* Initial standalone release of DropBus (`core/daemon.mjs`, `web-ui/index.html`, `protocol/job.schema.json`, `client-bridge/SYSTEM_PROMPT.md`, `scripts/leak_guard.mjs`, and example jobs).

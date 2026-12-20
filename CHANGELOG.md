# Changelog

## [0.4.0] - 2026-12-20
### Security Hardening
- Replaced untrusted `approved_by_user` inbox flags with a local-only SHA-256 hash-bound approval ledger (`~/.dropbus/approvals.json`, mode `0600`) shared by `core/daemon.mjs` and `bridges/telegram_bridge.mjs`.
- Added strict `tier0_allowed_cmds` and `tier1_allowed_cmds` allowlists plus expanded regex destructive-pattern detection with automatic Tier-2 escalation.
- Added per-boot `X-DropBus-Token` CSRF header and `Origin` validation to all Web Orchestrator `POST /api/*` routes.
- Added adversarial security bypass tests to `scripts/smoke_test.mjs` (forged self-approval, unlisted Tier-1 downgrade, `rmSync` evasion, and missing-token 403).

### Release & Supply-Chain Readiness
- Hardened `.github/workflows/ci.yml` with read-only `GITHUB_TOKEN` permissions, full commit SHA action pinning, and cross-platform Ubuntu/Windows/macOS test matrix.
- Added `CODE_OF_CONDUCT.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/dependabot.yml`, and updated `SECURITY.md` for `0.4.x`.
- Rewrote `README.md` Quickstart for the real Web AI workflow and added graphical `docs/assets/architecture.svg`.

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

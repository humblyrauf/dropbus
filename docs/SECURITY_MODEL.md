# DropBus Security Model

DropBus executes local commands on your machine. Treat your `spool/` folder with the same care as an SSH key or shell access.

## Built-In Guardrails

1. **No shell interpolation (`shell: false`):** Jobs spawn processes directly with an argument array (`cmd` + `args`), preventing shell injection via `;`, `&&`, or backticks.
2. **Tier-1 vs Tier-2 Approval Gate:**
   * `tier: 1` jobs run automatically unless they match a blocked pattern.
   * `tier: 2` jobs (or any job missing `tier`) are quarantined into `spool/review/` until explicitly approved in the local Web Orchestrator (`127.0.0.1:4173`) or via the allowlisted Telegram bridge.
3. **Blocked Pattern Scanner:** Even `tier: 1` jobs are quarantined if `cmd`, `args`, or `prompt` matches any entry in `tier2_blocked_patterns` (e.g. `rm -rf`, `git push --force`, `DROP TABLE`, `publish --production`).
4. **Workspace Allowlist:** Jobs can only target named workspaces declared in `dropbus.config.json`.
5. **Localhost-only Web UI:** The Web Orchestrator binds strictly to `127.0.0.1` and never exposes a public port.
6. **Telegram Chat Allowlist:** `bridges/telegram_bridge.mjs` drops every update whose `chat.id` does not match `DROPBUS_TELEGRAM_CHAT_ID`.
7. **Privacy Leak Guard (`npm run check:privacy`):** Scans the repository for local drive paths, email addresses, Google Drive file URLs, API keys, Telegram bot tokens, and Discord/Slack webhook URLs before you commit or push.

## User Responsibilities

* Never share your synced `spool/` folder with untrusted accounts.
* Keep `.env` and `dropbus.config.json` out of version control (both are in `.gitignore`).
* Use private, high-entropy topic names if using public `ntfy.sh`.

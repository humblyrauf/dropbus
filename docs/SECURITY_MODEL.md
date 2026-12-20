# DropBus Security Model

DropBus executes local commands on your machine. Treat your `spool/` folder with the same care as an SSH key or shell access.

## Built-In Guardrails (v0.4.0)

1. **Local-Only Hash-Bound Approval Ledger:** DropBus **never** trusts `approved_by_user: true` inside `spool/inbox/*.json`. Every untrusted approval flag is stripped on ingest. Human approvals from the Web Orchestrator or allowlisted Telegram bridge are written to a local-only file outside the synced `spool/` folder (`~/.dropbus/approvals.json`, mode `0600`) keyed by `job_id` plus the canonical `sha256` hash of the job payload. If any byte of a job changes after approval, the hash mismatches and it is re-quarantined.
2. **Enforced 3-Tier Policy & Auto-Escalation:**
   * `tier: 0` (read-only): Only commands in `tier0_allowed_cmds` (with read-only `git` subcommands). Anything else is auto-escalated to Tier 2.
   * `tier: 1` (safe local): Only commands in `tier1_allowed_cmds` that also pass all blocked substring and regex rules. Unlisted binaries are auto-escalated to Tier 2 even if the JSON claims `tier: 1`.
   * `tier: 2` (or missing tier): Always quarantined in `spool/review/` until recorded in the local approval ledger.
3. **Regex + Substring Safety Scanner:** Scans `cmd`, `args`, and `prompt` for destructive patterns (`rm -rf`, `shutil.rmtree`, `rmSync`, `unlinkSync`, `del /s`, `rmdir /s`, `git push`, `--force`, `DROP TABLE`, `TRUNCATE TABLE`, `publish --production`, piped `curl`/`wget` to shell).
4. **No Shell Interpolation (`shell: false`):** Jobs spawn processes directly with an argument array (`cmd` + `args`), preventing shell injection via `;`, `&&`, or backticks.
5. **Localhost-Only Web UI + CSRF Token:** The Web Orchestrator binds strictly to `127.0.0.1`, validates `Origin`, and requires an auto-generated per-boot `X-DropBus-Token` header on all `POST /api/*` routes.
6. **Workspace & Artifact Bounds:** Jobs can only target named workspaces declared in `dropbus.config.json`, and assertion paths are constrained strictly inside `spool/artifacts/`.
7. **Telegram Chat Allowlist:** `bridges/telegram_bridge.mjs` drops every update whose `chat.id` does not match `DROPBUS_TELEGRAM_CHAT_ID`.
8. **Privacy Leak Guard (`npm run check:privacy`):** Scans the repository for local drive paths, email addresses, Google Drive file URLs, API keys, Telegram bot tokens, and Discord/Slack webhook URLs before commit or push.

## User Responsibilities

* Never share your synced `spool/` folder with untrusted accounts.
* Keep `dropbus.config.json` and `~/.dropbus/approvals.json` outside your synced folder so a Web AI cannot modify its own allowlists or approval ledger.
* Keep `.env` and `dropbus.config.json` out of version control (both are in `.gitignore`).
* Use private, high-entropy topic names if using public `ntfy.sh`.

# Remote Channels: Telegram & Alternatives

DropBus works with a synced folder alone, or you can attach a remote mobile channel for push alerts, Tier-2 approvals from your phone, and quick link/note intake.

## Channel Comparison

| Channel | Included Bridge | Direction | Open Ports Needed? | Account / Cost | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Telegram Bot** | `bridges/telegram_bridge.mjs` | Two-way (alerts + commands + note intake) | No (long-polling) | Free | Full mobile control (`/status`, `/approve`, `/note`) |
| **ntfy.sh** | `bridges/webhook_notify.mjs` | One-way push alerts | No | Free / self-hostable | Privacy-first instant mobile notifications |
| **Discord Webhook** | `bridges/webhook_notify.mjs` | One-way alerts (two-way with a bot) | No | Free | Team or personal dev server channels |
| **Slack Webhook** | `bridges/webhook_notify.mjs` | One-way alerts | No | Free tier | Workspaces already living in Slack |
| **Pushover / Gotify** | Custom HTTP POST | One-way push alerts | No | One-time / self-hosted | Homelab & Raspberry Pi setups |
| **Cloudflare Worker** | Serverless forwarder | Always-on intake while laptop sleeps | No (cloud edge) | Free tier | Forwarding emails/links to Drive while laptop is off |

---

## 1. Telegram Bot Setup (Recommended for Two-Way Control)

`bridges/telegram_bridge.mjs` uses native Node `fetch` with Telegram long-polling. It requires **zero npm packages** and **zero open ports**.

### Step 1: Create a Bot and Find Your Chat ID

1. Message `@BotFather` on Telegram, run `/newbot`, and copy your bot token.
2. Start a chat with your new bot and send any message (e.g. `hi`).
3. Visit `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` in your browser and note your numeric `chat.id`.

### Step 2: Run the Bridge

```bash
export DROPBUS_TELEGRAM_TOKEN="<YOUR_BOT_TOKEN>"
export DROPBUS_TELEGRAM_CHAT_ID="<YOUR_NUMERIC_CHAT_ID>"
npm run bridge:telegram
```

### Supported Telegram Commands

* `/status`: Returns live daemon heartbeat, lane status, and queue counts.
* `/review`: Lists any Tier-2 jobs waiting for human approval.
* `/approve <job_id>`: Stamps `approved_by_user: true` and moves the job back into `spool/inbox/`.
* `/dismiss <job_id>`: Moves the quarantined job to `spool/dismissed/`.
* `/note <link or text>` (or any plain message): Appends a timestamped JSON line to `spool/notes.jsonl` so your Web AI client can triage links or ideas on your next session.

Security note: The bridge strictly ignores every message whose `chat.id` does not match `DROPBUS_TELEGRAM_CHAT_ID`.

---

## 2. ntfy.sh, Discord, or Slack Push Alerts

If you only want lightweight push alerts when a job finishes or enters Tier-2 review, use `bridges/webhook_notify.mjs`:

```bash
# Pick one or more:
export DROPBUS_NTFY_URL="https://ntfy.sh/dropbus-your-random-secret-topic"
# export DROPBUS_DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..."
# export DROPBUS_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/..."

npm run bridge:notify
```

Tip for `ntfy.sh`: Use a long, unguessable topic name (or self-host ntfy) since public `ntfy.sh` topics are readable by anyone who knows the topic name.

---

## 3. Always-On Intake While Your Laptop Is Asleep

If your laptop is closed and you want to send links or jobs from your phone immediately:

1. Point a free **Cloudflare Worker** (or GitHub Action / Google Apps Script) at a Telegram webhook or email forwarder.
2. Have the worker write a JSON file directly into your cloud-synced `spool/inbox/` or append to `spool/notes.jsonl` via the Google Drive / Dropbox API.
3. The next time your laptop wakes up, your local sync client pulls the file and DropBus processes it automatically.

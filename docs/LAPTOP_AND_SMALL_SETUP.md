# Running DropBus on a Laptop or Small Setup

DropBus is designed first for everyday personal hardware: a 4-8 GB RAM laptop, an older desktop, a mini-PC, or a Raspberry Pi.

## Why It Fits Small Hardware

* **Zero external runtime stack:** No Docker, no Redis, no PostgreSQL, no Python virtualenv required just to run the bus. Only Node.js `>= 18`.
* **Low idle overhead:** Typical daemon RSS is under `35 MB`. Setting `"poll_interval_ms": 3000` (or `5000` on battery) keeps idle CPU usage near 0%.
* **Sleep & lid-close safe:** Because the queue is plain JSON files in a synced folder, closing your laptop lid never corrupts state. Pending jobs wait in `spool/inbox/` and start automatically when your machine wakes up and cloud sync catches up.
* **Single-instance lock:** `spool/state/daemon.lock` prevents duplicate workers if your laptop resumes from sleep or restarts.

## Recommended Small-Setup Configuration

```json
{
  "spool_dir": "./spool",
  "poll_interval_ms": 3000,
  "ui_port": 4173,
  "machine_label": "my-laptop",
  "workspaces": {
    "default": "./workspace"
  },
  "runners": {
    "ollama": {
      "cmd": "ollama",
      "args": ["run", "qwen2.5-coder:7b", "{{PROMPT}}"]
    }
  }
}
```

### Tips for 8 GB RAM Laptops or Mini-PCs

1. **Prefer the `script` lane whenever possible:** Have your Web AI write a small Python or Node script and run it in the `script` lane (`0` local LLM RAM needed).
2. **Use 3B to 7B quantized local models:** For offline or private `llm` lane tasks, models like `qwen2.5-coder:7b` (4-bit) or `llama3.2:3b` fit comfortably alongside a browser.
3. **Keep timeouts realistic:** Set `"timeout_ms": 300000` (5 minutes) for media renders, Playwright captures, or local LLM calls on slower CPUs.

## Autostart in the Background

### Windows (Task Scheduler)

Create a logon task that runs Node hidden at startup:

```powershell
schtasks /Create /TN "DropBusDaemon" /SC ONLOGON /RL LIMITED `
  /TR "node.exe C:\path\to\dropbus\core\daemon.mjs"
```

### macOS (`launchd` User Agent)

Save as `~/Library/LaunchAgents/com.dropbus.daemon.plist` and load with `launchctl load ~/Library/LaunchAgents/com.dropbus.daemon.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.dropbus.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/node</string>
    <string>/Users/you/dropbus/core/daemon.mjs</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
```

### Linux / Raspberry Pi (`systemd` User Service)

Save as `~/.config/systemd/user/dropbus.service`, then run `systemctl --user enable --now dropbus`:

```ini
[Unit]
Description=DropBus Local Async Orchestrator
After=network-online.target

[Service]
WorkingDirectory=%h/dropbus
ExecStart=/usr/bin/node %h/dropbus/core/daemon.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

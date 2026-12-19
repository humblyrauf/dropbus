# Choosing a Folder Sync Transport

DropBus does not care how files arrive in `spool/inbox/`. Pick whichever sync transport fits your devices and privacy preferences.

| Transport | Best For | Web AI Compatibility | Notes |
| :--- | :--- | :--- | :--- |
| **Google Drive for Desktop** | Gemini Web + Windows/macOS laptops | Direct (native Drive tools) | Set `spool_dir` to your mounted Drive folder (e.g. `My Drive/DropBus/spool`). |
| **Syncthing** | Privacy-first LAN / peer-to-peer / Linux / Pi | Indirect (local-to-local) | Zero cloud vendor; great for pairing a laptop with a home mini-PC or Raspberry Pi. |
| **Dropbox / OneDrive / iCloud** | Multi-device laptops & phones | Supported via connectors or manual upload | Reliable background file sync across Windows, macOS, and iOS/Android. |
| **Local Folder (`./spool`)** | Testing, CI, or single-machine automation | Local scripts / Telegram bridge | Default out-of-the-box mode. |

## Avoiding Partial-Read Race Conditions

DropBus writes all state and output files atomically (`.tmp` followed by rename). When creating job files manually or from another tool, prefer writing to a temporary name and renaming to `.json` so the daemon never reads a half-written file.

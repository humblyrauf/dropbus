# Connecting a Web AI Client

DropBus works with any Web AI client that can read and write files in a synced cloud folder (such as Gemini with Google Drive, ChatGPT with connected cloud storage, or Claude with Drive/local sync).

## Setup Steps

1. Start DropBus locally (`npm start`) with `spool_dir` in `dropbus.config.json` pointed at your synced cloud folder (see [`docs/TRANSPORT_SETUP.md`](TRANSPORT_SETUP.md)). Confirm `spool/state/heartbeat.json` appears inside the synced folder.
2. Give your Web AI client the instructions in [`client-bridge/SYSTEM_PROMPT.md`](../client-bridge/SYSTEM_PROMPT.md) (paste into a Gemini Gem, Claude Project, or ChatGPT Custom Instructions, or share the repo URL directly) along with your synced `spool/` folder path.
3. Run your first handshake prompt:
   > *"Check `spool/state/heartbeat.json` to confirm my local machine is online, then dispatch a safe Tier-1 test job to `spool/inbox/` and read the verified result from `spool/outbox/`."*

## Workflow Pattern

1. Ask your Web AI to create a JSON job matching [`protocol/job.schema.json`](../protocol/job.schema.json) inside `spool/inbox/`.
2. DropBus moves the file to `spool/active/`, runs it in the `script` or `llm` lane, and checks `verify_assertions`.
3. Ask your Web AI to read `spool/outbox/<job_id>_result.json` (and any generated files in `spool/artifacts/`).
4. If you use the Telegram bridge, your Web AI can also read `spool/notes.jsonl` to triage links and ideas you captured from your phone.

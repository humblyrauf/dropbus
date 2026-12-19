# Connecting a Web AI Client

DropBus works with any Web AI client that can read and write files in a synced cloud folder (such as Gemini with Google Drive, ChatGPT with connected cloud storage, or Claude with Drive/local sync).

## Setup Steps

1. Point `spool_dir` in `dropbus.config.json` to your synced cloud folder (see [`docs/TRANSPORT_SETUP.md`](TRANSPORT_SETUP.md)).
2. Copy the instructions from [`client-bridge/SYSTEM_PROMPT.md`](../client-bridge/SYSTEM_PROMPT.md) into your Web AI client's Custom Instructions, Gem, Project Prompt, or opening message.
3. Verify your client can see `spool/state/heartbeat.json` to confirm your local machine is online.

## Workflow Pattern

1. Ask your Web AI to create a JSON job matching [`protocol/job.schema.json`](../protocol/job.schema.json) inside `spool/inbox/`.
2. DropBus moves the file to `spool/active/`, runs it in the `script` or `llm` lane, and verifies `verify_assertions`.
3. Ask your Web AI to read `spool/outbox/<job_id>_result.json` (and any generated files in `spool/artifacts/`).
4. If you use the Telegram bridge, your Web AI can also read `spool/notes.jsonl` to triage links and ideas you captured from your phone.

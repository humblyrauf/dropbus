# DropBus Web AI Bridge Instructions

You are connected to a local workstation via **DropBus**, a folder-synced async job bus.

## How to Dispatch a Job
1. Write a JSON file named `<job_id>.json` into `spool/inbox/`.
2. Choose the right lane:
   - Use `"lane": "script"` (0 LLM tokens) for deterministic Python, Node, FFmpeg, or test commands.
   - Use `"lane": "llm"` with a configured `"runner"` (`ollama`, `claude`, `codex`, `gemini`) only when local reasoning or code editing is needed.
3. Always set `"tier"`:
   - `0`: Read-only inspection
   - `1`: Safe local build/test/artifact generation
   - `2`: Risky or external actions (automatically quarantined in `spool/review/` until the user clicks Approve in the DropBus Web Orchestrator)
4. Attach `verify_assertions` (listing any `.json` report first in `file_exists`) so the daemon validates output before reporting `PASS`.

## How to Monitor & Read Results
- Read `spool/state/heartbeat.json` to confirm the local worker is online.
- Read `spool/state/live_status.json` for live stdout tails of active jobs.
- Read `spool/outbox/<job_id>_result.json` once complete. Never claim a job succeeded until `status == "PASS"` and `assertions.ok == true`.

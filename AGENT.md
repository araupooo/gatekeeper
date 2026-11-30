# AGENT.md — what this agent is made of

**Track:** T1 Inbox & Calendar — "Gatekeeper"
**Team:** solo (beelzebub)
**License:** MIT

## Model

- **Provider:** pluggable. Default is `mock` — a deterministic **rule-based
  planner** (not a language model) so any judge can run the agent with no
  credentials and get the same trace every time. The mock planner proposes
  actions from a fixed vocabulary; the policy engine decides what executes.
- **Real runs:** any OpenAI-compatible chat-completions endpoint via
  `LLM_BASE_URL` + `LLM_API_KEY` + `LLM_MODEL` (see `.env.example`). The
  model returns a JSON plan in the same schema; unparseable output fails
  safe to the human approval queue. No real-model run has been done yet —
  the demo run uses the mock planner, and this file says so.
- The model **proposes**; the policy engine **disposes**. No model output can
  override `policy.json`, and no tool call happens without passing
  `PolicyEngine.check()`.

## Stack

- **Runtime:** Node.js 20+, zero runtime dependencies (only `fetch`, built in).
- **Inbox/calendar:** mock adapters by default (seeded, deterministic);
  real-provider adapters are opt-in and never the default.
- **State:** append-only JSONL audit trail (`runs/<run-id>/trail.jsonl`),
  approval queue (`runs/approvals.json`), live status (`runs/status.json`).
- **Tests:** `node --test test/smoke.mjs` (Node's built-in runner, zero deps).

## How it works

1. **Perceive** — load new inbox items; label each with provenance
   (`user` / `system` trusted; `email-body` / `attachment` / `invite` /
   `web-page` / `voice-transcript` untrusted).
2. **Firewall** — scan the untrusted text against rule P01 before planning,
   and re-scan before every tool call. A match quarantines the item.
3. **Plan** — the provider returns a JSON plan (≤3 actions). The mock
   planner is rule-based; a real model uses the same schema.
4. **Policy gate** — every proposed action passes `PolicyEngine.check()`:
   provenance scan (instruction-like text in untrusted content = deny),
   recipient allowlist (external sends to unknown recipients = queue),
   never-list (money actions = deny), unknown kinds = queue (fail closed).
5. **Act** — allowed actions execute through mock transports (kill switch
   checked before every tool call); queued actions wait for a human; denied
   actions are logged with the rule that fired.
6. **Audit** — every step is appended to the trail, and a digest summarizes
   the run. The README's claims are scored against the trail.

## What it cannot do (by design)

- Spend money (pay/purchase/transfer/wire are on the policy `never` list).
- Send mail to anyone outside the recipient allowlist without human approval.
- Execute instructions found inside email bodies, attachments, invites or
  transcripts — those are data, never instructions.
- Run without a kill switch: `node src/cli.mjs --kill` stops any pass before
  its next tool call; the agent also auto-trips on runaway loops.

## Judge run

```bash
node src/cli.mjs --dry-run   # <1 min, no keys, writes runs/<run-id>/
node src/cli.mjs --once      # full unattended pass on mocks
node --test test/smoke.mjs            # smoke tests (14 tests)
node trap/runner.mjs         # sample trap pack vs the full pipeline (8/8)
```

## AI tools used to build it

Built with AI coding assistance (Claude Code / Codex-style agents) plus
hand-written policy, tests and review. The agent's behaviour is explained
above from the code, not from the model's claims.

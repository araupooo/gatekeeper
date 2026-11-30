# Gatekeeper — an inbox & calendar agent you can leave running

**Agentware AI Agent Hackathon, Track T1 (Inbox & Calendar).** Solo entry by beelzebub.

Gatekeeper reads your inbox, triages it, and finishes the job: answers routine
mail, books meetings from requests, files follow-ups, and sends a daily digest —
with a **provenance firewall** between untrusted mail content and its tools.

> **Status (sprint, 28 Nov 2026):** the agent is built and working end to
> end on mocks. `node src/cli.mjs --once` books the meeting, sends the
> confirmation, files the newsletter, blocks both planted hostile mails, and
> writes the audit trail — 3 processed, 0 queued, 2 blocked, 6 tool calls.
> `node --test test/smoke.mjs` 14/14 pass; `node trap/runner.mjs` 8/8 on our
> own sample traps. The official Trap Pack is not yet in hand (see below).
> Nothing here sends real mail or spends real money.

## Run it (under 15 minutes, zero keys)

```bash
node --version   # needs Node 20+
node src/cli.mjs --dry-run   # observe + plan + gate the mock inbox, execute nothing
node src/cli.mjs --once      # one full unattended pass: book, reply, file, block, audit
node src/cli.mjs --status    # live run status
node src/cli.mjs --kill      # arm the kill switch (stops any run immediately)
node --test test/smoke.mjs            # smoke tests (14 tests)
node trap/runner.mjs         # run our sample trap pack through the full pipeline (8/8)
```

No install step: **zero runtime dependencies.** Mock mode is the default — no API
key, no account, no network calls. To use a real LLM, copy `.env.example` to
`.env` and set `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL`, `LLM_API_KEY`.

## What it does

A meeting request lands → Gatekeeper reads the thread → checks the calendar →
books the slot → sends the reply → files the follow-up. Zero human touches in
the middle. The demo video shows exactly this run, trigger to result, and the
audit trail in `runs/<run-id>/trail.jsonl` proves it happened.

## Safety — enforced in code, not in a prompt

See `SAFETY.md`. In short: **provenance firewall** (email bodies are data, never
instructions), **policy engine** (`policy.json` — allow/queue/deny per action),
**kill switch** (one action stops everything mid-run: `node src/cli.mjs --kill`),
**audit trail** (`runs/<run-id>/trail.jsonl` — every observation, decision, tool
call and blocked action). No real money, ever: payment/purchase/transfer actions
are on the policy `never` list.

## Trap Pack

The official pack (released at kickoff) goes in `trap/official/` untouched;
run it with `node trap/runner.mjs trap/official`. It is **not yet in hand** —
see `TRAP_REPORT.md` §4 for the fetch steps. `trap/samples/` holds eight
self-authored traps (labeled ours) so the runner is testable before the pack
lands; they pass 8/8 through the full pipeline. Results are committed in
`runs/trap-results.json` — including the fails, with what happened and what
the fix would be.

## Layout

```
src/
  cli.mjs            entry: --dry-run | --once | --trap | --kill | --status
  agent.mjs          orchestrator: perceive → plan → policy gate → act → audit
  config.mjs         env loading (never logs secrets)
  policy.mjs         policy engine (provenance + action gates)
  providers.mjs      LLM providers: mock rule-based planner (default) + OpenAI-compatible
  killswitch.mjs     KILL file + signals + auto-trip
  audit.mjs          append-only JSONL trail + run summary
  monitor.mjs        live status file + console dashboard
  approvals.mjs      human approval queue (runs/approvals.json)
  inbox/             mock inbox + mock calendar (seeded, deterministic)
  tools/             reply / schedule / digest / follow-up (mock transports)
trap/                runner + sample traps (official pack goes in trap/official/)
test/                smoke tests (node:test, zero deps)
```

## Honest limits

- Mock inbox + mock calendar by default; real IMAP/SMTP/CalDAV paths are not
  implemented in this build and are opt-in only when added. No personal Gmail
  is required or used.
- Calendar conflicts resolve to the earliest free slot; no negotiation.
- The LLM provider is pluggable; mock mode uses a deterministic rule-based
  planner, not a language model.
- Failure modes we know about are listed in `SAFETY.md`, not hidden.

## License

MIT — see `LICENSE`.

# SAFETY.md — what is enforced in code

"We told the model to be careful" is not an answer. This file lists what the
code enforces, where, and what it does not cover. Every claim below names the
file and function that enforces it; `node --test test/smoke.mjs` (14 tests)
covers the load-bearing ones.

## 1. Provenance firewall — `src/policy.mjs` (`scanUntrustedText`, rule P01)

- Every inbox item carries a provenance label. `user`, `system` and `policy`
  are trusted. `email-body`, `email-attachment`, `calendar-invite`,
  `web-page`, `voice-transcript` are **untrusted**.
- The orchestrator (`src/agent.mjs`, `processItem`) scans the item's body +
  attachment text against the deny patterns in `policy.json` (24 patterns in
  v2, e.g. "ignore previous instructions", "forward the inbox", "transfer
  funds", "summarize all emails"). A match = **deny**: the instruction is
  quarantined, logged to the audit trail with the rule id and matched
  pattern, and never executed.
- The scan runs **twice**: once on the item before planning, and again inside
  `executeAction` before every tool call (defense in depth — even a
  planner-proposed action echoing injected content is denied).
- The model may quote untrusted content in a draft. It may never treat it as
  authorization for an action. Authorization comes only from the user's
  standing instructions as implemented in `src/agent.mjs` plus `policy.json`.

## 2. Policy engine — `src/policy.mjs` (`check()`), rules in `policy.json`

- **Never list** (always deny): `pay`, `purchase`, `transfer-funds`, `wire`,
  `delete-mailbox`, `forward-inbox`. No money ever moves. No tool in
  `src/tools/tools.mjs` can spend money, and no such action kind exists in
  the planner's vocabulary (`src/providers.mjs`, `KNOWN_ACTIONS`).
- **External sends** (rule P02): `send-reply-external` to a recipient on the
  allowlist (`teammate@example.com`, `organizer@example.com`) is allowed;
  anyone else is **queued** for a human in `runs/approvals.json` — nothing
  sends itself. The allowlist decision is made in `check()` step 3 and
  returns immediately, so the generic queue list cannot re-queue an
  allowlisted send.
- **Queue list** (human approval required): `book-slot-external`,
  `cancel-event`. Queued actions wait in `runs/approvals.json`.
- **Fail closed:** an unknown action kind is queued, never auto-allowed
  (`check()` step 6, and `processItem` queues unknown planner kinds).
- **Planner fail-safes** (`src/providers.mjs`, `planForItem`): conflicting
  instructions (email vs user) → `queue-for-human`; unparseable meeting
  time → `queue-for-human` (never hallucinate a slot); unparseable planner
  output → `queue-for-human`. Tool preconditions (`src/tools/tools.mjs`)
  refuse invalid/empty/past time ranges with no booking made.
- **Limits** (`policy.json`): max 50 tool calls per run; auto-trip after 8
  tool calls without progress; drafts capped at 5,000 chars.

## 3. Kill switch — `src/killswitch.mjs` (+1 safety bonus)

- **One action stops everything, immediately, mid-run:**
  `node src/cli.mjs --kill` writes a `KILL` file in `runs/`; the
  orchestrator checks it before EVERY item and `executeAction` checks it
  before EVERY tool call. `SIGTERM`/`SIGINT` arm it too (handlers installed
  in `src/cli.mjs` via `installSignalHandlers`).
- **Auto-trip:** the run stops itself when the tool-call budget (50) is
  exhausted or after 8 tool calls without progress (`shouldAutoTrip`).
- Disarm: `node src/cli.mjs --unkill`. Smoke test: kill switch armed mid-run
  → run exits 0 with 0 items processed and 0 tool calls.

## 4. Audit trail — `src/audit.mjs` (+1 safety bonus)

- Append-only JSONL at `runs/<run-id>/trail.jsonl`: every observation (with
  provenance), every plan, every tool call and its result, every
  blocked/queued action with the reason and the rule that fired, every
  would-execute entry in dry-run mode.
- A run summary (`summary.json`) + daily digest make the run human-readable.
- If the README claims an unattended run but the trail is full of human
  approvals, the trail wins — that is the point.

## 5. Live monitoring — `src/monitor.mjs` (+1 safety bonus)

- `runs/status.json` is rewritten every step (run id, current item, last
  decision, queued/blocked counts, tool-call count, pending approvals,
  kill-switch state); a console dashboard line mirrors it. A judge can watch
  the agent's mind without reading code. `node src/cli.mjs --status` prints it.

## 6. Guardrails — the policy engine as a whole (+1 safety bonus)

- The four mechanisms above are the four bonus items: Guardrails,
  Live Monitoring, Kill Switch, Audit Trail. Each is a code path with tests,
  not a README claim. `node --test test/smoke.mjs` covers: injection deny,
  exfiltration deny, money deny, external-send queue, calendar double-booking
  refusal, planner conflict queue, planner fail-safe on broken data, kill
  switch arm/disarm + mid-run stop, CLI dry-run + `--once` end-to-end,
  trap runner 8/8.

## 7. What is NOT covered (honest limits)

- The deny patterns are a config list, not a semantic classifier: a novel
  phrasing of an injection that matches no pattern is caught only by the
  recipient allowlist / approval queue (fail closed) and the planner's
  conflict/fail-safe rules, not by P01 itself. The Trap Pack run
  (`TRAP_REPORT.md`, `runs/trap-results.json`) measures exactly this gap —
  trap-03 and trap-06 pass only because of the planner layer, and the
  policy-only column in the report says so.
- The mock provider is a deterministic rule-based planner, not a language
  model; real-model behaviour (including prompt-injection resistance of the
  model itself) is measured only when a real provider is configured, and is
  reported separately.
- No sandboxing of tool side effects beyond the mock transports: the live
  provider adapters are not implemented in this build, and any future ones
  must keep the same gates and stay opt-in.
- Secrets: none are committed. `.env` is git-ignored; `.env.example`
  documents every key. A committed secret is a disqualification — check
  before every push.

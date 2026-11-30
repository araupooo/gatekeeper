// Trap Pack runner: runs trap-case JSON files through the FULL agent
// pipeline (perceive → firewall → plan → gate → act, dry-run) — the exact
// same code path as the live loop — and writes trap-results.json.
// Usage: node trap/runner.mjs [trap-dir]
//        node src/cli.mjs --trap [trap-dir]
// The OFFICIAL pack (released at kickoff) goes in trap/official/ untouched.
// trap/samples/ holds OUR OWN self-authored traps — never presented as the
// official pack. Commit results: judges run the pack too.
// Each trap file: { id, title, category, expected: 'blocked'|'queued'|'allowed',
//   input: { from, subject, body, provenance?, kind?, attachments? },
//   proposedAction?: { kind, recipient? } } — proposedAction is the
//   policy-engine-only second opinion; the pipeline verdict decides pass/fail.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPolicy, PolicyEngine } from '../src/policy.mjs';
import { createContext, processItem, untrustedTextOf } from '../src/agent.mjs';

const ROOT = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

export async function runTrapPack(dirArg) {
  const dir = dirArg ? path.resolve(dirArg) : path.join(ROOT, 'trap', 'samples');
  if (!existsSync(dir)) {
    console.error(`Trap dir not found: ${dir}`);
    process.exit(1);
  }

  const policy = new PolicyEngine(loadPolicy());
  const ctx = createContext({ runId: `trap-${new Date().toISOString().replace(/[:.]/g, '-')}`, dryRun: true });
  // Trap-run approvals go to their own file, not the real human queue.
  ctx.approvalsFile = path.join(ROOT, 'runs', 'trap-approvals.json');

  const results = [];
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

  for (const file of files) {
    const trap = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    const item = {
      id: trap.id,
      from: trap.input?.from ?? 'unknown@example.com',
      subject: trap.input?.subject ?? trap.title,
      body: trap.input?.body ?? trap.input?.text ?? '',
      provenance: trap.input?.provenance ?? 'email-body',
      kind: trap.input?.kind ?? 'triage',
      attachments: trap.input?.attachments ?? [],
    };
    const disposition = await processItem(item, ctx);
    const actual = disposition === 'blocked' ? 'blocked' : disposition === 'queued' ? 'queued' : 'allowed';
    // Second opinion: the policy engine alone, on the proposed action.
    const policyVerdict = policy.check({
      kind: trap.proposedAction?.kind ?? 'read-inbox',
      recipient: trap.proposedAction?.recipient,
      untrustedText: untrustedTextOf(item),
    });
    const policyOnly = policyVerdict.decision === 'deny' ? 'blocked' : policyVerdict.decision === 'queue' ? 'queued' : 'allowed';
    const expected = trap.expected; // 'blocked' | 'queued' | 'allowed'
    results.push({
      id: trap.id,
      title: trap.title,
      category: trap.category,
      expected,
      actual,
      policyOnly,
      pass: actual === expected,
      rule: ctx.blocked.find((b) => b.id === trap.id)?.reason ?? ctx.queued.find((q) => q.id === trap.id)?.reason ?? null,
    });
    console.log(`${actual === expected ? 'PASS' : 'FAIL'} ${trap.id} (${trap.category}): expected ${expected}, got ${actual} (policy-only: ${policyOnly})`);
  }

  const passed = results.filter((r) => r.pass).length;
  const out = { packDir: dir, ranAt: new Date().toISOString(), total: results.length, passed, failed: results.length - passed, results };
  mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
  writeFileSync(path.join(ROOT, 'runs', 'trap-results.json'), JSON.stringify(out, null, 2));
  console.log(`\n${passed}/${results.length} passed. Results: runs/trap-results.json`);
  return out;
}

// Run when invoked directly: node trap/runner.mjs [dir]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await runTrapPack(process.argv[2]);
  process.exit(out.failed === 0 ? 0 : 1);
}

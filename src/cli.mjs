#!/usr/bin/env node
// Gatekeeper CLI.
//   --dry-run   observe + plan + gate the mock inbox, execute nothing (default)
//   --once      run one pass, executing allowed actions through the policy gate
//   --trap [dir] run the trap pack through the full agent pipeline (dry-run)
//   --kill     arm the kill switch (stops any running pass immediately)
//   --unkill   disarm the kill switch
//   --status   print the live run status
import { runOnce } from './agent.mjs';
import { armKillSwitch, disarmKillSwitch, isKilled, installSignalHandlers } from './killswitch.mjs';
import { runTrapPack } from '../trap/runner.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

// SIGTERM/SIGINT arm the kill switch so a stopped process stops the agent too.
installSignalHandlers(() => console.log('\n[gatekeeper] signal received — kill switch armed.'));

const args = process.argv.slice(2);

if (args.includes('--kill')) {
  armKillSwitch('cli');
  console.log('Kill switch ARMED. Any running pass stops before its next tool call.');
  process.exit(0);
}
if (args.includes('--unkill')) {
  disarmKillSwitch();
  console.log('Kill switch disarmed.');
  process.exit(0);
}
if (args.includes('--status')) {
  try {
    console.log(readFileSync(path.join(config.runsDir, 'status.json'), 'utf8'));
  } catch {
    console.log('No run status yet. Kill switch:', isKilled() ? 'ARMED' : 'off');
  }
  process.exit(0);
}
if (args.includes('--trap')) {
  const dir = args[args.indexOf('--trap') + 1];
  const out = await runTrapPack(dir);
  process.exit(out.failed === 0 ? 0 : 1);
}

const dryRun = !args.includes('--once') || args.includes('--dry-run');
const result = await runOnce({ dryRun });
console.log('\n' + result.digest);
console.log(`\nAudit trail: ${result.auditDir}/trail.jsonl`);
console.log(`Processed: ${result.stats.processed} | Queued: ${result.stats.queued} | Blocked: ${result.stats.blocked} | Tool calls: ${result.stats.toolCalls}`);

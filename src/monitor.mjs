// Live monitoring: a run-status file updated every step + a console line.
// A judge (or the user) can watch the agent's mind without reading code.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

export function writeStatus(status) {
  const file = path.join(config.runsDir, 'status.json');
  writeFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...status }, null, 2));
}

export function dashboardLine(status) {
  const parts = [
    `run=${status.runId}`,
    `step=${status.step ?? '-'}`,
    `item=${status.currentItem ?? '-'}`,
    `decision=${status.lastDecision ?? '-'}`,
    `queued=${status.queued ?? 0}`,
    `blocked=${status.blocked ?? 0}`,
    `kill=${status.killed ? 'ARMED' : 'off'}`,
  ];
  console.log('[gatekeeper] ' + parts.join(' | '));
}

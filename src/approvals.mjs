// Approval queue: actions the policy engine queued for a human.
// Persisted as runs/approvals.json (JSON array, append-only in practice).
// Nothing queued here ever executes itself — a human reviews and re-runs.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

export const APPROVALS_FILE = path.join(config.runsDir, 'approvals.json');

export function loadApprovals(file = APPROVALS_FILE) {
  try {
    if (!existsSync(file)) return [];
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

export function queueApproval({ runId, itemId, action, reason }, file = APPROVALS_FILE) {
  mkdirSync(path.dirname(file), { recursive: true });
  const queue = loadApprovals(file);
  const entry = {
    id: `appr-${queue.length + 1}`,
    ts: new Date().toISOString(),
    run: runId,
    itemId,
    action,
    reason,
    status: 'pending',
  };
  queue.push(entry);
  writeFileSync(file, JSON.stringify(queue, null, 2));
  return entry;
}

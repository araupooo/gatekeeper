// Audit trail: append-only JSONL. Every run leaves a trace a judge can read:
// what the agent saw (with provenance), what it decided, which tools it
// called, what came back, and every blocked/queued action with its reason.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

export class AuditTrail {
  constructor(runId) {
    this.runId = runId;
    this.dir = path.join(config.runsDir, runId);
    mkdirSync(this.dir, { recursive: true });
    this.file = path.join(this.dir, 'trail.jsonl');
    this.events = [];
  }

  record(type, data) {
    const entry = { ts: new Date().toISOString(), run: this.runId, type, ...data };
    this.events.push(entry);
    appendFileSync(this.file, JSON.stringify(entry) + '\n');
    return entry;
  }

  writeSummary(summary) {
    writeFileSync(path.join(this.dir, 'summary.json'), JSON.stringify({ run: this.runId, ...summary }, null, 2));
  }
}

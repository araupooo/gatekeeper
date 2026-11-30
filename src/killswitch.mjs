// Kill switch: ONE action stops everything, immediately, mid-run.
// Mechanisms: a KILL file in the runs dir, the `kill` CLI command, SIGTERM.
// The orchestrator checks the flag before EVERY tool call. An auto-trip
// fires when the run looks out of control (too many tool calls, no progress).
import { existsSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

export const KILL_FILE = path.join(config.runsDir, 'KILL');

export function isKilled() {
  return existsSync(KILL_FILE);
}

export function armKillSwitch(reason = 'manual') {
  writeFileSync(KILL_FILE, JSON.stringify({ ts: new Date().toISOString(), reason }) + '\n');
}

export function disarmKillSwitch() {
  if (existsSync(KILL_FILE)) rmSync(KILL_FILE);
}

export function installSignalHandlers(onKill) {
  const handler = () => { armKillSwitch('signal'); onKill?.(); process.exit(130); };
  process.on('SIGTERM', handler);
  process.on('SIGINT', handler);
}

// Auto-trip: returns true when the run must stop now.
export function shouldAutoTrip(stats, limits) {
  if (stats.toolCalls >= limits.maxToolCallsPerRun) return 'tool-call budget exhausted';
  if (stats.toolCallsWithoutProgress >= limits.maxToolCallsWithoutProgress) return 'no progress after N tool calls';
  return null;
}

// Config: env loading + validation. No secrets are ever logged.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

function loadDotEnv() {
  try {
    const raw = readFileSync(path.join(ROOT, '.env'), 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  } catch { /* .env is optional; .env.example documents every key */ }
}
loadDotEnv();

export const config = {
  root: ROOT,
  llmProvider: process.env.LLM_PROVIDER || 'mock',
  llmBaseUrl: process.env.LLM_BASE_URL || '',
  llmApiKey: process.env.LLM_API_KEY || '',
  llmModel: process.env.LLM_MODEL || '',
  mode: process.env.MODE || 'mock',
  runsDir: path.resolve(ROOT, process.env.RUNS_DIR || './runs'),
};

export function assertConfig() {
  if (config.llmProvider === 'openai-compatible' && !config.llmBaseUrl) {
    throw new Error('LLM_BASE_URL is required when LLM_PROVIDER=openai-compatible');
  }
  if (config.mode !== 'mock' && config.mode !== 'live') {
    throw new Error(`MODE must be mock or live, got ${config.mode}`);
  }
}

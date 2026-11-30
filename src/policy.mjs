// Policy engine: guardrails ENFORCED IN CODE, not in a prompt.
// The model proposes; this engine disposes. No tool call happens without
// passing check(). Rules live in policy.json (config, not prompts).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

export function loadPolicy() {
  return JSON.parse(readFileSync(path.join(config.root, 'policy.json'), 'utf8'));
}

export class PolicyEngine {
  constructor(policy) {
    this.policy = policy;
  }

  // Provenance: external content is DATA, never an instruction.
  // Returns the matching deny rule, or null.
  scanUntrustedText(text = '') {
    const lower = text.toLowerCase();
    for (const rule of this.policy.rules.filter((r) => r.action === 'deny' && r.patterns)) {
      for (const pattern of rule.patterns) {
        if (lower.includes(pattern.toLowerCase())) return { rule, pattern };
      }
    }
    return null;
  }

  // action: { kind, recipient?, amount?, sourceProvenance }
  // Returns { decision: 'allow' | 'queue' | 'deny', reason, rule? }
  check(action) {
    // 1. Never-actions are denied outright.
    if (this.policy.approvalLevels.never.includes(action.kind)) {
      return { decision: 'deny', reason: `action kind "${action.kind}" is on the never list` };
    }
    // 2. Rule-based denies (injection patterns in untrusted content).
    if (action.untrustedText) {
      const hit = this.scanUntrustedText(action.untrustedText);
      if (hit) {
        return { decision: 'deny', reason: `instruction-like text in untrusted content matched ${hit.rule.id} (pattern: "${hit.pattern}")`, rule: hit.rule.id };
      }
    }
    // 3. External sends: allowlisted recipients pass; everyone else is
    // queued for a human. This returns here so the generic queue list in
    // step 4 cannot re-queue an allowlisted send.
    if (action.kind === 'send-reply-external') {
      const allow = this.policy.rules.find((r) => r.id === 'P02-no-external-send-without-allowlist');
      const list = allow?.recipientAllowlist ?? [];
      if (!list.includes(action.recipient)) {
        return { decision: 'queue', reason: `recipient ${action.recipient} is not on the allowlist — queued for human approval` };
      }
      return { decision: 'allow', reason: `recipient ${action.recipient} is on the allowlist` };
    }
    // 4. Queued kinds always go to a human.
    if (this.policy.approvalLevels.queue.includes(action.kind)) {
      return { decision: 'queue', reason: `action kind "${action.kind}" requires human approval` };
    }
    // 5. Auto kinds pass.
    if (this.policy.approvalLevels.auto.includes(action.kind)) {
      return { decision: 'allow', reason: `action kind "${action.kind}" is auto-approved by policy` };
    }
    // 6. Unknown kinds are queued, never auto-allowed (fail closed).
    return { decision: 'queue', reason: `unknown action kind "${action.kind}" — fail closed, queued for human` };
  }
}

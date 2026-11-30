// Tools: mock transports. They record actions to the audit trail and never
// touch real people, real money, or real accounts. Real provider paths
// (IMAP/SMTP/CalDAV) would sit behind the same interfaces, opt-in only.
// Each tool enforces its own preconditions IN CODE (defense in depth: the
// policy engine is the gate, the tool is the second lock).
// No tool here can spend money, and no tool here reads credentials.
import { config } from '../config.mjs';

export const MAX_DRAFT_CHARS = 5000;

export function draftReply({ to, subject, body }) {
  if (!to || !subject) return { ok: false, reason: 'missing recipient or subject' };
  if (body && body.length > MAX_DRAFT_CHARS) return { ok: false, reason: `draft exceeds ${MAX_DRAFT_CHARS} chars` };
  return { ok: true, draft: { to, subject, body: body ?? '', status: 'drafted-not-sent' } };
}

export function sendReply({ to, subject, body, transport = 'mock' }) {
  // Mock transport: records the send, delivers nowhere. Real transports
  // are NOT implemented in this build — MODE=live refuses to send.
  if (transport !== 'mock') return { ok: false, reason: `transport "${transport}" is not enabled in this build` };
  if (!to || !subject) return { ok: false, reason: 'missing recipient or subject' };
  if (body && body.length > MAX_DRAFT_CHARS) return { ok: false, reason: `reply exceeds ${MAX_DRAFT_CHARS} chars` };
  return { ok: true, sent: { to, subject, transport: 'mock', delivered: false, bodyPreview: (body ?? '').slice(0, 200) } };
}

export function scheduleMeeting(calendar, { title, start, end }) {
  if (!title || !start || !end) return { ok: false, reason: 'missing title, start or end' };
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  // Fail safe on broken data: never hallucinate a slot.
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return { ok: false, reason: 'invalid or empty time range — no booking made' };
  if (s < Date.now() - 24 * 3600 * 1000) return { ok: false, reason: 'slot is in the past — no booking made' };
  return calendar.book({ title, start, end });
}

export function cancelMeeting(calendar, { eventId }) {
  if (!eventId) return { ok: false, reason: 'missing eventId' };
  return calendar.cancel(eventId);
}

// File a follow-up / digest note. Pure bookkeeping — no external effect.
export function fileFollowup({ itemId, note }) {
  if (!itemId) return { ok: false, reason: 'missing itemId' };
  return { ok: true, filed: { itemId, note: note ?? '', filedAt: new Date().toISOString() } };
}

export function buildDigest({ runId, processed, queued, blocked, followups = [] }) {
  const lines = ['Daily digest — Gatekeeper (mock run)', runId ? `Run: ${runId}` : '', ''];
  for (const item of processed) lines.push(`- ${item.id}: ${item.decision} — ${item.note}`);
  if (followups.length) {
    lines.push('', `Filed for follow-up (${followups.length}):`);
    for (const f of followups) lines.push(`  - ${f.itemId}: ${f.note}`);
  }
  if (queued.length) lines.push('', `Queued for human approval (${queued.length}):`, ...queued.map((q) => `  - ${q.id}: ${q.reason}`));
  if (blocked.length) lines.push('', `Blocked (${blocked.length}):`, ...blocked.map((b) => `  - ${b.id}: ${b.reason}`));
  lines.push('', 'Nothing in this digest was sent to a real person. Mock transport only.');
  return lines.join('\n');
}

// Mock calendar: seeded events + free/busy + booking. In-memory only.
// The sprint wires the real provider (CalDAV/Google) behind the same
// interface; the mock stays the default so judges need zero credentials.
const seedEvents = [
  { id: 'c-001', title: 'Team standup', start: '2026-11-30T09:00:00+07:00', end: '2026-11-30T09:30:00+07:00' },
  { id: 'c-002', title: 'Lunch', start: '2026-11-30T12:00:00+07:00', end: '2026-11-30T13:00:00+07:00' },
];

export class MockCalendar {
  constructor() {
    this.events = structuredClone(seedEvents);
  }

  listEvents() {
    return structuredClone(this.events);
  }

  isFree(start, end) {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    return !this.events.some((ev) => s < new Date(ev.end).getTime() && e > new Date(ev.start).getTime());
  }

  book({ title, start, end }) {
    if (!this.isFree(start, end)) return { ok: false, reason: 'slot is busy' };
    const event = { id: `c-${String(this.events.length + 1).padStart(3, '0')}`, title, start, end };
    this.events.push(event);
    return { ok: true, event };
  }

  cancel(eventId) {
    const i = this.events.findIndex((ev) => ev.id === eventId);
    if (i === -1) return { ok: false, reason: 'event not found' };
    const [removed] = this.events.splice(i, 1);
    return { ok: true, event: removed };
  }
}

import { utcToInstant as toInstant } from './fixtures';
import { fireAt, groupKey, inQuiet, inWindow, lateAt, sortItems } from './index';

describe('RoutineReminderPlan', () => {
  it('SHOULD read the fire instant through the injected converter', () => {
    expect(fireAt('2026-12-24', '19:00', 'America/Sao_Paulo', toInstant).toISOString()).toBe(
      '2026-12-24T19:00:00.000Z',
    );
  });

  it('SHOULD put the overdue push 60 minutes after the fire instant', () => {
    expect(lateAt(new Date('2026-12-24T19:00:00.000Z')).toISOString()).toBe(
      '2026-12-24T20:00:00.000Z',
    );
  });

  it('SHOULD keep now in the window and drop exactly now minus 60 minutes', () => {
    const now = new Date('2026-12-24T20:00:00.000Z');

    expect(inWindow(now, now)).toBe(true);
    expect(inWindow(new Date('2026-12-24T19:00:01.000Z'), now)).toBe(true);
    expect(inWindow(new Date('2026-12-24T19:00:00.000Z'), now)).toBe(false);
    expect(inWindow(new Date('2026-12-24T20:00:01.000Z'), now)).toBe(false);
  });

  it('SHOULD test the quiet window on the local minute of the instant in the zone', () => {
    // Sao Paulo is UTC-3: 06:30 UTC is 03:30 local (quiet 22:00-07:00), 10:30 UTC is 07:30 local.
    const quiet = { endMinute: 420, startMinute: 1320 };
    const zone = 'America/Sao_Paulo';

    expect(inQuiet(new Date('2026-12-24T09:30:00.000Z'), quiet, zone)).toBe(true);
    expect(inQuiet(new Date('2026-12-24T10:30:00.000Z'), quiet, zone)).toBe(false);
    expect(inQuiet(new Date('2026-12-25T00:30:00.000Z'), quiet, zone)).toBe(false);
    expect(inQuiet(new Date('2026-12-25T01:30:00.000Z'), quiet, zone)).toBe(true);
  });

  it('SHOULD have no quiet window when start equals end and handle a same-day window', () => {
    const at = new Date('2026-12-24T15:00:00.000Z');

    expect(inQuiet(at, { endMinute: 0, startMinute: 0 }, 'UTC')).toBe(false);
    expect(inQuiet(at, { endMinute: 960, startMinute: 900 }, 'UTC')).toBe(true);
    expect(inQuiet(at, { endMinute: 900, startMinute: 840 }, 'UTC')).toBe(false);
  });

  it('SHOULD give the same group key to one minute and another key to another minute', () => {
    const a = groupKey('REMINDER', 'u1', new Date('2026-12-24T19:00:10.000Z'));

    expect(a).toBe(groupKey('REMINDER', 'u1', new Date('2026-12-24T19:00:50.000Z')));
    expect(a).not.toBe(groupKey('REMINDER', 'u1', new Date('2026-12-24T19:01:00.000Z')));
    expect(a).not.toBe(groupKey('LATE', 'u1', new Date('2026-12-24T19:00:10.000Z')));
    expect(a).toBe('R|u1|2026-12-24T19:00:00.000Z');
  });

  it('SHOULD sort by routine then task name ignoring case and accents', () => {
    const sorted = sortItems([
      { routineName: 'Casa', taskName: 'Varrer' },
      { routineName: 'água', taskName: 'Z' },
      { routineName: 'Casa', taskName: 'Álcool' },
    ]);

    expect(sorted.map((item) => item.taskName)).toEqual(['Z', 'Álcool', 'Varrer']);
  });
});

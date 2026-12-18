import { resolveExternalInboxDate } from './external-inbox-date';

describe('resolveExternalInboxDate', () => {
  const now = new Date('2026-12-17T01:30:00.000Z');

  it('SHOULD default to today in the user time zone', () => {
    expect(resolveExternalInboxDate(undefined, 'America/Sao_Paulo', now)).toBe('2026-12-16');
    expect(resolveExternalInboxDate(null, 'Asia/Tokyo', now)).toBe('2026-12-17');
  });

  it('SHOULD keep a YYYY-MM-DD day as sent (trimmed)', () => {
    expect(resolveExternalInboxDate(' 2026-12-20 ', 'America/Sao_Paulo', now)).toBe('2026-12-20');
  });

  it('SHOULD convert an ISO date-time to its local date in the user time zone', () => {
    expect(resolveExternalInboxDate('2026-12-16T20:00:00.000Z', 'America/Sao_Paulo', now)).toBe(
      '2026-12-16',
    );
    expect(resolveExternalInboxDate('2026-12-16T20:00:00Z', 'Asia/Tokyo', now)).toBe('2026-12-17');
    expect(resolveExternalInboxDate('2026-12-16T20:00:00-03:00', 'America/Sao_Paulo', now)).toBe(
      '2026-12-16',
    );
  });

  it('SHOULD return an invalid value as sent so the use case answers DATE_OUT_OF_RANGE', () => {
    expect(resolveExternalInboxDate('not-a-date', 'America/Sao_Paulo', now)).toBe('not-a-date');
    expect(resolveExternalInboxDate(123 as never, 'America/Sao_Paulo', now)).toBe('');
    expect(resolveExternalInboxDate('2026-12-16T20:00:00', 'America/Sao_Paulo', now)).toBe(
      '2026-12-16T20:00:00',
    );
  });
});

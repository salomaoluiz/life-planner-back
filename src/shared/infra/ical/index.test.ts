import { escapeText, foldLine, serializeCalendar } from './index';
import { CalendarEvent } from './types';

const now = new Date('2026-12-07T17:15:00Z');
const base: CalendarEvent = {
  end: { date: '2027-04-14', time: '15:30' },
  start: { date: '2027-04-14', time: '15:00' },
  summary: 'Check-in · Hotel Alfama',
  uid: 'booking-1-start@life-planner',
};
const props = { name: 'Lisboa e Porto · Life Planner' };

describe('escapeText', () => {
  it('SHOULD escape backslash, semicolon, comma and every newline kind', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('SHOULD keep a short line untouched', () => {
    expect(foldLine('SUMMARY:short')).toBe('SUMMARY:short');
  });

  it('SHOULD fold at 75 octets AND never split a multi-byte character', () => {
    const line = `DESCRIPTION:${'ã✈'.repeat(60)}`;
    const folded = foldLine(line);
    const physical = folded.split('\r\n');

    expect(physical.length).toBeGreaterThan(1);
    expect(physical.every((part) => Buffer.byteLength(part) <= 75)).toBe(true);
    expect(physical.slice(1).every((part) => part.startsWith(' '))).toBe(true);
    expect(physical.join('').replace(/ /g, '')).toBe(line.replace(/ /g, ''));
    expect(folded.includes('�')).toBe(false);
  });
});

describe('serializeCalendar', () => {
  it('SHOULD write the calendar properties AND a floating timed event (golden)', () => {
    const body = serializeCalendar(
      {
        events: [
          {
            ...base,
            description: 'Code: 8841-2207\nPhone: +351 21',
            lastModified: new Date('2026-12-02T10:00:00Z'),
            location: 'Rua de São Miguel 12, Lisboa',
            status: 'TENTATIVE',
            url: 'https://example.com/b',
          },
        ],
        props,
      },
      now,
    );

    expect(body).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Life Planner//Travel//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Lisboa e Porto · Life Planner',
        'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
        'X-PUBLISHED-TTL:PT1H',
        'BEGIN:VEVENT',
        'UID:booking-1-start@life-planner',
        'DTSTAMP:20261207T171500Z',
        'LAST-MODIFIED:20261202T100000Z',
        'DTSTART:20270414T150000',
        'DTEND:20270414T153000',
        'SUMMARY:Check-in · Hotel Alfama',
        'LOCATION:Rua de São Miguel 12\\, Lisboa',
        'URL:https://example.com/b',
        'DESCRIPTION:Code: 8841-2207\\nPhone: +351 21',
        'STATUS:TENTATIVE',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    );
  });

  it('SHOULD write an all-day event with VALUE=DATE and TRANSP AND default the status', () => {
    const body = serializeCalendar(
      {
        events: [{ ...base, end: { date: '2027-04-23' }, start: { date: '2027-04-14' } }],
        props,
      },
      now,
    );

    expect(body).toContain('DTSTART;VALUE=DATE:20270414\r\n');
    expect(body).toContain('DTEND;VALUE=DATE:20270423\r\n');
    expect(body).toContain('STATUS:CONFIRMED\r\n');
    expect(body).toContain('TRANSP:TRANSPARENT\r\n');
    expect(body).not.toContain('LAST-MODIFIED');
  });

  it('SHOULD fold a long escaped note without breaking the file', () => {
    const body = serializeCalendar(
      { events: [{ ...base, description: `Note: ${'ç, é; '.repeat(40)}` }], props },
      now,
    );

    expect(body.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(body.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});

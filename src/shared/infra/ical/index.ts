import { CalendarEvent, CalendarMoment, SerializeCalendarInput } from './types';

const CRLF = '\r\n';
const MAX_OCTETS = 75;

// RFC 5545 3.3.11: backslash, semicolon, comma and newlines.
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/[;,]/g, (char) => `\\${char}`)
    .replace(/\r\n|\r|\n/g, '\\n');
}

// RFC 5545 3.1: lines of at most 75 octets; a continuation starts with one space. Never splits a UTF-8 character.
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let octets = 0;

  for (const char of line) {
    const size = Buffer.byteLength(char);

    if (octets + size > MAX_OCTETS) {
      parts.push(current);
      current = ' ';
      octets = 1;
    }

    current += char;
    octets += size;
  }
  parts.push(current);

  return parts.join(CRLF);
}

function compactDate(date: string): string {
  return date.replace(/-/g, '');
}
function dateProperty(name: string, moment: CalendarMoment): string {
  return moment.time
    ? `${name}:${floating(moment)}`
    : `${name};VALUE=DATE:${compactDate(moment.date)}`;
}
function eventLines(event: CalendarEvent, stamp: string): string[] {
  const lines = [
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${stamp}`,
    ...(event.lastModified ? [`LAST-MODIFIED:${utc(event.lastModified)}`] : []),
    dateProperty('DTSTART', event.start),
    dateProperty('DTEND', event.end),
    `SUMMARY:${escapeText(event.summary)}`,
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
    `STATUS:${event.status ?? 'CONFIRMED'}`,
    ...(event.start.time ? [] : ['TRANSP:TRANSPARENT']),
    'END:VEVENT',
  ];

  return lines;
}
function floating(moment: CalendarMoment): string {
  return `${compactDate(moment.date)}T${(moment.time ?? '00:00').replace(':', '')}00`;
}
function utc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

// Spec 153 FR 3, 8: RFC 5545 without a library. Times are floating (no TZID, no Z); DTSTAMP is UTC.
export function serializeCalendar(input: SerializeCalendarInput, now: Date = new Date()): string {
  const stamp = utc(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Life Planner//Travel//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(input.props.name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...input.events.flatMap((event) => eventLines(event, stamp)),
    'END:VCALENDAR',
  ];

  return lines.map(foldLine).join(CRLF) + CRLF;
}

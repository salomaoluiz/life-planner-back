// The owner's calendar day (São Paulo time), `YYYY-MM-DD`; `en-CA` formats it this way.
export function saoPauloToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
  }).format(now);
}

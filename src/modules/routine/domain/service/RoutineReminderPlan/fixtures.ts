// A converter that reads the wall time as UTC: tests fix the instants without a time zone database.
export function utcToInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00.000Z`);
}

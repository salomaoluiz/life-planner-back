// `date` is an ISO day, `time` is `HH:mm`. A moment without a time is a whole day.
export interface CalendarEvent {
  description?: string;
  // Exclusive for an all-day event (the day after the last day), as RFC 5545 says.
  end: CalendarMoment;
  lastModified?: Date;
  location?: string;
  start: CalendarMoment;
  status?: 'CANCELLED' | 'CONFIRMED' | 'TENTATIVE';
  summary: string;
  uid: string;
  url?: string;
}
export interface CalendarMoment {
  date: string;
  time?: null | string;
}
export interface CalendarProps {
  name: string;
}
export interface SerializeCalendarInput {
  events: CalendarEvent[];
  props: CalendarProps;
}

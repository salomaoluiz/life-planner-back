import { TripPlacePriority } from '@travel/domain/enum';

export const CALENDAR_LOCALES = ['pt-BR', 'en-US'] as const;
export type CalendarLocale = (typeof CALENDAR_LOCALES)[number];
export const DEFAULT_CALENDAR_LOCALE: CalendarLocale = 'pt-BR';

export interface CalendarLabels {
  allTravelers: string;
  arrival: string;
  cancelled: string;
  checkIn: string;
  checkOut: string;
  code: string;
  flight: string;
  itineraryDay: (day: number) => string;
  months: string[];
  note: string;
  phone: string;
  pickUp: string;
  priority: Record<TripPlacePriority, string>;
  return: string;
  supplier: string;
  toBook: string;
  travelers: string;
  trip: string;
  weekdays: string[];
}

const LABELS: Record<CalendarLocale, CalendarLabels> = {
  'en-US': {
    allTravelers: 'All travelers',
    arrival: 'Arrival: ',
    cancelled: 'Cancelled · ',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    code: 'Code: ',
    flight: 'Flight: ',
    itineraryDay: (day) => `Itinerary · Day ${day}`,
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    note: 'Note: ',
    phone: 'Phone: ',
    pickUp: 'Pick-up',
    priority: {
      [TripPlacePriority.MAYBE]: 'Maybe',
      [TripPlacePriority.MUST]: 'Must see',
      [TripPlacePriority.WANT]: 'Want to see',
    },
    return: 'Return',
    supplier: 'Supplier: ',
    toBook: 'To book · ',
    travelers: 'Travelers: ',
    trip: 'Trip',
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
  'pt-BR': {
    allTravelers: 'Todos os viajantes',
    arrival: 'Chegada: ',
    cancelled: 'Cancelada · ',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    code: 'Código: ',
    flight: 'Voo: ',
    itineraryDay: (day) => `Roteiro · Dia ${day}`,
    months: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
    note: 'Nota: ',
    phone: 'Telefone: ',
    pickUp: 'Retirada',
    priority: {
      [TripPlacePriority.MAYBE]: 'Talvez',
      [TripPlacePriority.MUST]: 'Imperdível',
      [TripPlacePriority.WANT]: 'Quero ver',
    },
    return: 'Devolução',
    supplier: 'Fornecedor: ',
    toBook: 'A reservar · ',
    travelers: 'Viajantes: ',
    trip: 'Viagem',
    weekdays: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
  },
};

export function calendarLabels(locale: CalendarLocale): CalendarLabels {
  return LABELS[locale];
}

// "Sat, 17 Apr" / "sáb, 17 abr", optionally followed by " · 11:00".
export function formatCalendarDay(
  date: string,
  time: null | string | undefined,
  locale: CalendarLocale,
): string {
  const labels = calendarLabels(locale);
  const parsed = new Date(`${date}T00:00:00Z`);
  const day = `${labels.weekdays[parsed.getUTCDay()]}, ${parsed.getUTCDate()} ${labels.months[parsed.getUTCMonth()]}`;

  return time ? `${day} · ${time}` : day;
}

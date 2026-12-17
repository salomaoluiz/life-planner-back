import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 157 section 8: push and summary texts are built here, in the user's locale, from the item snapshot. Never an
// amount and never the confirmation code (the center shows the code).
export interface TravelText {
  body: string;
  title: string;
}

// Spec 158 FR 27: "rain unlikely|possible|likely" of the eve sentence.
const RAIN = {
  'en-US': { LIKELY: 'likely', POSSIBLE: 'possible', UNLIKELY: 'unlikely' },
  'pt-BR': { LIKELY: 'provável', POSSIBLE: 'possível', UNLIKELY: 'pouco provável' },
} as const;

// Spec 162 FR 17: "Dólar a R$ 5,48 · Nova York: faltam USD 600".
const CURRENCY_NAMES: Record<NotificationLocale, Record<string, string>> = {
  'en-US': { EUR: 'Euro', USD: 'Dollar' },
  'pt-BR': { EUR: 'Euro', USD: 'Dólar' },
};

const COPY = {
  'en-US': {
    activity: (title: string, time: string) => `${title} at ${time}`,
    anticipated: (event: string, time: string, tomorrow: boolean) =>
      `${event} ${tomorrow ? 'tomorrow ' : ''}${time}`,
    anticipatedBody: 'Sent early because of your quiet hours',
    budgetOver: 'Trip budget exceeded',
    budgetWarning: 'Trip budget at 80%',
    carPickup: (time: string) => `Car pickup at ${time}`,
    carReturn: (time: string) => `Car return at ${time}`,
    checkin: (time: string) => `Check-in at ${time}`,
    checkout: (time: string) => `Check-out at ${time}`,
    closingClosed: (card: string, count: number, trip: string) =>
      `${card} invoice closed: check ${count} expenses of the trip ${trip}`,
    closingDue: (card: string, count: number, trip: string, day: string) =>
      `${card} invoice is due on ${day}: ${count} expenses of ${trip} still estimated`,
    dayOver: "Today's spending passed the day amount",
    events: {
      CAR_PICKUP: 'Car pickup',
      CAR_RETURN: 'Car return',
      CHECK_IN: 'Check-in',
      CHECK_OUT: 'Check-out',
      FLIGHT: 'Flight',
    },
    flight24h: 'Flight tomorrow: online check-in',
    flight24hBody: (route: string, time: string) =>
      `Usually opens 24 h before · ${[route, time].filter(Boolean).join(' ')}`,
    flight3h: (route: string) => `Flight in 3 hours${route ? `: ${route}` : ''}`,
    fxAlert: (currency: string, rate: string, trip: string, left: string) => ({
      body: trip,
      title: `${currency} at ${rate} · ${trip}: ${left} left`,
    }),
    late: 'late',
    leftToPay: (booking: string) => `${booking}: left to pay`,
    noExpenses: 'No trip expenses today',
    noExpensesBody: (trip: string) => `Tap to log · ${trip}`,
    preparation: (items: string) => `Preparation: ${items}`,
    statusEnd: (trip: string) => `Trip to ${trip} ended yesterday: Complete`,
    statusEve: (trip: string, city: string, max: number, min: number, rain: string) =>
      `Trip to ${trip} starts tomorrow. Tomorrow in ${city}: ${max}° / ${min}°, rain ${rain}.`,
    statusStart: (trip: string) => `Trip to ${trip} starts today: Start`,
    toBook: (booking: string) => `${booking}: to book`,
    transport1h: (title: string) => `${title} in 1 hour`,
  },
  'pt-BR': {
    activity: (title: string, time: string) => `${title} às ${time}`,
    anticipated: (event: string, time: string, tomorrow: boolean) =>
      `${event} ${tomorrow ? 'amanhã ' : ''}${time}`,
    anticipatedBody: 'Aviso antecipado por causa do horário silencioso',
    budgetOver: 'Orçamento da viagem estourado',
    budgetWarning: 'Orçamento da viagem em 80%',
    carPickup: (time: string) => `Retirada do carro às ${time}`,
    carReturn: (time: string) => `Devolução do carro às ${time}`,
    checkin: (time: string) => `Check-in às ${time}`,
    checkout: (time: string) => `Check-out às ${time}`,
    closingClosed: (card: string, count: number, trip: string) =>
      `Fatura do ${card} fechou: confira ${count} gastos da viagem ${trip}`,
    closingDue: (card: string, count: number, trip: string, day: string) =>
      `Fatura do ${card} vence dia ${day}: ${count} gastos de ${trip} ainda estimados`,
    dayOver: 'Gastos de hoje passaram do valor do dia',
    events: {
      CAR_PICKUP: 'Retirada do carro',
      CAR_RETURN: 'Devolução do carro',
      CHECK_IN: 'Check-in',
      CHECK_OUT: 'Check-out',
      FLIGHT: 'Voo',
    },
    flight24h: 'Voo amanhã: check-in online',
    flight24hBody: (route: string, time: string) =>
      `Costuma abrir 24 h antes · ${[route, time].filter(Boolean).join(' ')}`,
    flight3h: (route: string) => `Voo em 3 horas${route ? `: ${route}` : ''}`,
    fxAlert: (currency: string, rate: string, trip: string, left: string) => ({
      body: trip,
      title: `${currency} a ${rate} · ${trip}: faltam ${left}`,
    }),
    late: 'atrasado',
    leftToPay: (booking: string) => `${booking}: falta pagar`,
    noExpenses: 'Nenhum gasto da viagem hoje',
    noExpensesBody: (trip: string) => `Toque para lançar · ${trip}`,
    preparation: (items: string) => `Preparação: ${items}`,
    statusEnd: (trip: string) => `Viagem a ${trip} terminou ontem: Concluir`,
    statusEve: (trip: string, city: string, max: number, min: number, rain: string) =>
      `Viagem a ${trip} começa amanhã. Amanhã em ${city}: ${max}° / ${min}°, chuva ${rain}.`,
    statusStart: (trip: string) => `Viagem a ${trip} começa hoje: Iniciar`,
    toBook: (booking: string) => `${booking}: a reservar`,
    transport1h: (title: string) => `${title} em 1 hora`,
  },
} as const;

type Copy = (typeof COPY)[NotificationLocale];

function eventName(item: NotificationItemInput, copy: Copy): string {
  const { bookingKind, description, event } = item.snapshot;

  switch (bookingKind) {
    case 'CAR_RENTAL':
      return event === 'END' ? copy.events.CAR_RETURN : copy.events.CAR_PICKUP;
    case 'FLIGHT':
      return copy.events.FLIGHT;
    case 'LODGING':
      return event === 'END' ? copy.events.CHECK_OUT : copy.events.CHECK_IN;
    default:
      return description;
  }
}
function timeOf(item: NotificationItemInput): string {
  return item.snapshot.eventLocal?.slice(11, 16) ?? '';
}

// FR 4 and section 8: a timed reminder. "tomorrow" is told when the event is on a later local day than the notice.
export function reminderText(
  item: NotificationItemInput,
  locale: NotificationLocale,
  noticeDate: string,
): TravelText {
  const copy = COPY[locale];
  const time = timeOf(item);
  const route = item.snapshot.location ?? '';
  const title = item.snapshot.description;

  if (item.snapshot.anticipated) {
    const tomorrow = (item.snapshot.eventLocal?.slice(0, 10) ?? noticeDate) > noticeDate;

    return {
      body: copy.anticipatedBody,
      title: copy.anticipated(eventName(item, copy), time, tomorrow),
    };
  }

  switch (item.snapshot.offsetKey) {
    case 'ACTIVITY_1H':
      return { body: route, title: copy.activity(title, time) };
    case 'CAR_PICKUP_2H':
      return { body: title, title: copy.carPickup(time) };
    case 'CAR_RETURN_2H':
      return { body: title, title: copy.carReturn(time) };
    case 'CHECKIN_2H':
      return { body: title, title: copy.checkin(time) };
    case 'CHECKOUT_1H':
      return { body: title, title: copy.checkout(time) };
    case 'FLIGHT_3H':
      return { body: [title, time].filter(Boolean).join(' · '), title: copy.flight3h(route) };
    case 'FLIGHT_24H':
      return { body: copy.flight24hBody(route, time), title: copy.flight24h };
    default:
      return { body: route, title: copy.transport1h(title) };
  }
}

// FR 16-18: urgent travel notices (day expenses, budget).
export function urgentTravelText(
  item: NotificationItemInput,
  locale: NotificationLocale,
): TravelText {
  const copy = COPY[locale];
  const trip = item.snapshot.tripName ?? '';

  if (item.type === 'TRAVEL_FX_ALERT') {
    const { currency = '', left = '', rate = '' } = item.snapshot;
    const name = CURRENCY_NAMES[locale][currency] ?? currency;
    const text = Number(rate).toFixed(2);

    return copy.fxAlert(
      name,
      `R$ ${locale === 'en-US' ? text : text.replace('.', ',')}`,
      trip,
      left,
    );
  }

  if (item.type === 'TRAVEL_DAY_EXPENSES') {
    return { body: copy.noExpensesBody(trip), title: copy.noExpenses };
  }

  const titles: Record<string, string> = {
    DAY: copy.dayOver,
    OVER: copy.budgetOver,
    WARNING: copy.budgetWarning,
  };

  return { body: trip, title: titles[item.snapshot.offsetKey ?? 'DAY'] ?? copy.dayOver };
}

// The one-line text of a summary item (no amounts).
export function travelLine(item: NotificationItemInput, locale: NotificationLocale): string {
  const copy = COPY[locale];
  const { labels = [], labelsLate = [], more = 0, offsetKey, tripName = '' } = item.snapshot;
  const first = labels[0] ?? item.snapshot.description;

  if (item.type === 'TRAVEL_STATUS') {
    const { weather } = item.snapshot;

    if (item.snapshot.event === 'EVE' && weather) {
      return copy.statusEve(
        tripName,
        weather.city,
        weather.max,
        weather.min,
        RAIN[locale][weather.rain],
      );
    }

    return item.snapshot.event === 'END' ? copy.statusEnd(tripName) : copy.statusStart(tripName);
  }

  if (item.type === 'TRAVEL_CLOSING') {
    const { cardName = '', count = 0, dueDay = '' } = item.snapshot;

    return offsetKey === 'DUE'
      ? copy.closingDue(cardName, count, tripName, dueDay)
      : copy.closingClosed(cardName, count, tripName);
  }

  if (item.type === 'TRAVEL_PREPARATION') {
    if (offsetKey === 'TO_BOOK') {
      return copy.toBook(first);
    }
    if (offsetKey === 'LEFT_TO_PAY') {
      return copy.leftToPay(first);
    }

    const items = labels.map((label, index) =>
      labelsLate.includes(index) ? `${label} (${copy.late})` : label,
    );

    return copy.preparation(more > 0 ? `${items.join(', ')} +${more}` : items.join(', '));
  }

  const time = timeOf(item);

  return `${eventName(item, copy)}${time ? ` ${time}` : ''}: ${first}`;
}

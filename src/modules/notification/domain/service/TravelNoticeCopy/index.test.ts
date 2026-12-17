import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import { reminderText, travelLine, urgentTravelText } from './index';

function item(
  type: NotificationItemInput['type'],
  snapshot: Partial<NotificationItemInput['snapshot']>,
): NotificationItemInput {
  return {
    dueDate: '2027-02-10',
    module: 'TRAVEL',
    owner: 'USER' as NotificationItemInput['owner'],
    ownerId: 'owner',
    route: '/travel/t',
    snapshot: { description: 'Hotel Alfama', ...snapshot },
    sourceId: 'src',
    state: 'DUE_TODAY',
    type,
  };
}

describe('reminderText', () => {
  const flight = item('TRAVEL_BOOKING', {
    bookingKind: 'FLIGHT',
    eventLocal: '2027-02-10T20:10',
    location: 'GRU → LIS',
    offsetKey: 'FLIGHT_24H',
  });

  it('SHOULD write the 24 h flight reminder in both locales without the code', () => {
    expect(reminderText(flight, 'pt-BR', '2027-02-09')).toEqual({
      body: 'Costuma abrir 24 h antes · GRU → LIS 20:10',
      title: 'Voo amanhã: check-in online',
    });
    expect(reminderText(flight, 'en-US', '2027-02-09').title).toBe(
      'Flight tomorrow: online check-in',
    );
  });

  it('SHOULD write the 3 h flight reminder with the route', () => {
    expect(
      reminderText(
        { ...flight, snapshot: { ...flight.snapshot, offsetKey: 'FLIGHT_3H' } },
        'pt-BR',
        '2027-02-10',
      ).title,
    ).toBe('Voo em 3 horas: GRU → LIS');
  });

  it('SHOULD use the anticipated form with tomorrow only on a later day', () => {
    const pickup = item('TRAVEL_BOOKING', {
      anticipated: true,
      bookingKind: 'CAR_RENTAL',
      event: 'START',
      eventLocal: '2027-02-16T06:30',
      offsetKey: 'CAR_PICKUP_2H',
    });

    expect(reminderText(pickup, 'pt-BR', '2027-02-15').title).toBe(
      'Retirada do carro amanhã 06:30',
    );
    expect(reminderText(pickup, 'en-US', '2027-02-16').title).toBe('Car pickup 06:30');
    expect(reminderText(pickup, 'pt-BR', '2027-02-15').body).toBe(
      'Aviso antecipado por causa do horário silencioso',
    );
  });

  it('SHOULD write each timed offset', () => {
    function at(offsetKey: string): string {
      return reminderText(
        item('TRAVEL_BOOKING', { eventLocal: '2027-02-10T15:00', offsetKey }),
        'en-US',
        '2027-02-10',
      ).title;
    }

    expect(at('CHECKIN_2H')).toBe('Check-in at 15:00');
    expect(at('CHECKOUT_1H')).toBe('Check-out at 15:00');
    expect(at('CAR_PICKUP_2H')).toBe('Car pickup at 15:00');
    expect(at('CAR_RETURN_2H')).toBe('Car return at 15:00');
    expect(at('ACTIVITY_1H')).toBe('Hotel Alfama at 15:00');
    expect(at('TRANSPORT_1H')).toBe('Hotel Alfama in 1 hour');
  });
});

describe('urgentTravelText', () => {
  it('SHOULD write the day expenses and the budget notices', () => {
    const base = { tripName: 'Portugal' };

    expect(urgentTravelText(item('TRAVEL_DAY_EXPENSES', base), 'pt-BR')).toEqual({
      body: 'Toque para lançar · Portugal',
      title: 'Nenhum gasto da viagem hoje',
    });
    expect(
      urgentTravelText(item('TRAVEL_BUDGET', { ...base, offsetKey: 'OVER' }), 'en-US').title,
    ).toBe('Trip budget exceeded');
    expect(
      urgentTravelText(item('TRAVEL_BUDGET', { ...base, offsetKey: 'WARNING' }), 'en-US').title,
    ).toBe('Trip budget at 80%');
    expect(
      urgentTravelText(item('TRAVEL_BUDGET', { ...base, offsetKey: 'DAY' }), 'pt-BR').title,
    ).toBe('Gastos de hoje passaram do valor do dia');
  });
});

describe('urgentTravelText rate alert (spec 162 FR 17)', () => {
  const snapshot = { currency: 'USD', left: 'USD 600', rate: '5.480000', tripName: 'Nova York' };

  it('SHOULD write the dollar rate, the trip and what is left in the locale', () => {
    expect(urgentTravelText(item('TRAVEL_FX_ALERT', snapshot), 'pt-BR').title).toBe(
      'Dólar a R$ 5,48 · Nova York: faltam USD 600',
    );
    expect(urgentTravelText(item('TRAVEL_FX_ALERT', snapshot), 'en-US').title).toBe(
      'Dollar at R$ 5.48 · Nova York: USD 600 left',
    );
  });

  it('SHOULD fall back to the currency code for a currency without a name', () => {
    expect(
      urgentTravelText(item('TRAVEL_FX_ALERT', { ...snapshot, currency: 'GBP' }), 'en-US').title,
    ).toContain('GBP at R$ 5.48');
  });
});

describe('travelLine', () => {
  it('SHOULD write the eve line with the weather sentence (spec 158 FR 27)', () => {
    const weather = { city: 'Lisbon', max: 18, min: 11, rain: 'UNLIKELY' as const };

    expect(
      travelLine(item('TRAVEL_STATUS', { event: 'EVE', tripName: 'Portugal', weather }), 'en-US'),
    ).toBe('Trip to Portugal starts tomorrow. Tomorrow in Lisbon: 18° / 11°, rain unlikely.');
    expect(
      travelLine(
        item('TRAVEL_STATUS', {
          event: 'EVE',
          tripName: 'Portugal',
          weather: { ...weather, rain: 'POSSIBLE' },
        }),
        'pt-BR',
      ),
    ).toBe('Viagem a Portugal começa amanhã. Amanhã em Lisbon: 18° / 11°, chuva possível.');
    expect(
      travelLine(
        item('TRAVEL_STATUS', {
          event: 'EVE',
          tripName: 'Portugal',
          weather: { ...weather, rain: 'LIKELY' },
        }),
        'en-US',
      ),
    ).toContain('rain likely');
  });

  it('SHOULD write the status lines', () => {
    expect(travelLine(item('TRAVEL_STATUS', { event: 'START', tripName: 'Lisbon' }), 'en-US')).toBe(
      'Trip to Lisbon starts today: Start',
    );
    expect(travelLine(item('TRAVEL_STATUS', { event: 'END', tripName: 'Lisboa' }), 'pt-BR')).toBe(
      'Viagem a Lisboa terminou ontem: Concluir',
    );
  });

  it('SHOULD write the preparation lines', () => {
    expect(
      travelLine(
        item('TRAVEL_PREPARATION', {
          labels: ['Bank', 'eSIM'],
          labelsLate: [1],
          more: 2,
          offsetKey: 'CHECKLIST',
        }),
        'en-US',
      ),
    ).toBe('Preparation: Bank, eSIM (late) +2');
    expect(
      travelLine(item('TRAVEL_PREPARATION', { labels: ['Hotel'], offsetKey: 'TO_BOOK' }), 'pt-BR'),
    ).toBe('Hotel: a reservar');
    expect(
      travelLine(
        item('TRAVEL_PREPARATION', { labels: ['Hotel'], offsetKey: 'LEFT_TO_PAY' }),
        'en-US',
      ),
    ).toBe('Hotel: left to pay');
  });

  it('SHOULD write a booking line with the event and the time', () => {
    expect(
      travelLine(
        item('TRAVEL_BOOKING', {
          bookingKind: 'LODGING',
          event: 'START',
          eventLocal: '2027-02-10T15:00',
        }),
        'en-US',
      ),
    ).toBe('Check-in 15:00: Hotel Alfama');
    expect(
      travelLine(
        item('TRAVEL_BOOKING', { bookingKind: 'LODGING', event: 'END', labels: ['Hotel X'] }),
        'pt-BR',
      ),
    ).toBe('Check-out: Hotel X');
  });
});

describe('travelLine invoice notices (spec 163 FR 24)', () => {
  const snapshot = { cardName: 'Visa', count: 5, dueDay: '12', tripName: 'Lisbon' };

  it('SHOULD write the closed and the due lines in both locales, without amounts', () => {
    expect(travelLine(item('TRAVEL_CLOSING', { ...snapshot, offsetKey: 'CLOSED' }), 'en-US')).toBe(
      'Visa invoice closed: check 5 expenses of the trip Lisbon',
    );
    expect(travelLine(item('TRAVEL_CLOSING', { ...snapshot, offsetKey: 'DUE' }), 'en-US')).toBe(
      'Visa invoice is due on 12: 5 expenses of Lisbon still estimated',
    );
    expect(travelLine(item('TRAVEL_CLOSING', { ...snapshot, offsetKey: 'CLOSED' }), 'pt-BR')).toBe(
      'Fatura do Visa fechou: confira 5 gastos da viagem Lisbon',
    );
    expect(travelLine(item('TRAVEL_CLOSING', { ...snapshot, offsetKey: 'DUE' }), 'pt-BR')).toBe(
      'Fatura do Visa vence dia 12: 5 gastos de Lisbon ainda estimados',
    );
  });

  it('SHOULD survive a snapshot without the optional parts', () => {
    expect(travelLine(item('TRAVEL_CLOSING', {}), 'en-US')).toContain('invoice closed');
  });
});

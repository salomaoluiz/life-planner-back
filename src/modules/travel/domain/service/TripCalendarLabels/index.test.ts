import { calendarLabels, formatCalendarDay } from './index';

describe('calendar labels', () => {
  it('SHOULD give the same keys in both locales', () => {
    expect(Object.keys(calendarLabels('en-US')).sort()).toEqual(
      Object.keys(calendarLabels('pt-BR')).sort(),
    );
  });

  it('SHOULD number the itinerary day in each language', () => {
    expect(calendarLabels('en-US').itineraryDay(3)).toBe('Itinerary · Day 3');
    expect(calendarLabels('pt-BR').itineraryDay(3)).toBe('Roteiro · Dia 3');
  });

  it('SHOULD format a day with and without time', () => {
    expect(formatCalendarDay('2027-04-17', '11:00', 'en-US')).toBe('Sat, 17 Apr · 11:00');
    expect(formatCalendarDay('2027-04-17', null, 'pt-BR')).toBe('sáb, 17 abr');
  });
});

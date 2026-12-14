import { TripBookingStatus } from '@travel/domain/enum';

import { bookingPreparation, checklistByRecipient, checklistLine, pendingChecklist } from './index';

function item(
  id: string,
  title: string,
  daysBefore: null | number,
  travelerId: null | string = null,
) {
  return { daysBefore, doneAt: null, id, title, travelerId };
}

describe('pendingChecklist', () => {
  it('SHOULD list items due today and late until the start date', () => {
    const items = [item('a', 'Bank', 10), item('b', 'eSIM', 5), item('c', 'No deadline', null)];

    expect(pendingChecklist(items, '2027-02-20', '2027-02-10').map((i) => i.id)).toEqual(['a']);
    expect(pendingChecklist(items, '2027-02-20', '2027-02-17').map((i) => i.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('SHOULD stop after the start date and skip done items', () => {
    expect(pendingChecklist([item('a', 'Bank', 10)], '2027-02-20', '2027-02-21')).toEqual([]);
    expect(
      pendingChecklist(
        [{ ...item('a', 'Bank', 10), doneAt: new Date() }],
        '2027-02-20',
        '2027-02-12',
      ),
    ).toEqual([]);
  });
});

describe('checklistByRecipient', () => {
  it('SHOULD give an item to its member and fall back to every member for none or a guest', () => {
    const pending = pendingChecklist(
      [item('a', 'Bank', 10, 't1'), item('b', 'eSIM', 10, 'guest'), item('c', 'Visa', 10)],
      '2027-02-20',
      '2027-02-10',
    );
    const result = checklistByRecipient(pending, new Map([['t1', 'u1']]), ['u1', 'u2']);

    expect(result.get('u1')?.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(result.get('u2')?.map((i) => i.id)).toEqual(['b', 'c']);
  });
});

describe('checklistLine', () => {
  it('SHOULD cut at 3 titles, mark the late ones and the state', () => {
    const pending = pendingChecklist(
      [item('a', 'A', 12), item('b', 'B', 10), item('c', 'C', 10), item('d', 'D', 10)],
      '2027-02-20',
      '2027-02-10',
    );
    const line = checklistLine(pending, '2027-02-10');

    expect(line).toEqual({ late: [0], more: 1, state: 'DUE_TODAY', titles: ['A', 'B', 'C'] });
  });
});

describe('bookingPreparation', () => {
  const booking = {
    payAtProperty: false,
    startDate: '2027-02-20',
    status: TripBookingStatus.TO_BOOK,
  };

  it('SHOULD flag a TO_BOOK booking within 14 days only', () => {
    expect(bookingPreparation(booking, null, '2027-02-10')).toEqual({
      kind: 'TO_BOOK',
      state: 'UPCOMING',
    });
    expect(bookingPreparation(booking, null, '2027-01-31')).toBeNull();
  });

  it('SHOULD flag left to pay within 7 days, not at the property', () => {
    const confirmed = { ...booking, status: TripBookingStatus.CONFIRMED };

    expect(bookingPreparation(confirmed, 5000, '2027-02-14')?.kind).toBe('LEFT_TO_PAY');
    expect(bookingPreparation(confirmed, 5000, '2027-02-10')).toBeNull();
    expect(
      bookingPreparation({ ...confirmed, payAtProperty: true }, 5000, '2027-02-14'),
    ).toBeNull();
    expect(bookingPreparation(confirmed, 0, '2027-02-14')).toBeNull();
    expect(bookingPreparation(confirmed, 5000, '2027-02-20')?.state).toBe('DUE_TODAY');
  });
});

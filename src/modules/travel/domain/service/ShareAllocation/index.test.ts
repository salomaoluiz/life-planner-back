import { TripShareMode } from '@travel/domain/enum';
import { allocate, checkShare } from '@travel/domain/service/ShareAllocation';

function people(ids: string[]) {
  return ids.map((travelerId, position) => ({ position, travelerId }));
}

describe('allocate', () => {
  it('splits R$ 100.00 by 3 giving the extra cent to the payer group first', () => {
    const result = allocate({
      amount: 10000,
      mode: TripShareMode.EQUAL,
      payerGroupTravelerIds: ['a'],
      people: people(['a', 'b', 'c']),
    });

    expect(result).toEqual([
      { part: 3334, travelerId: 'a' },
      { part: 3333, travelerId: 'b' },
      { part: 3333, travelerId: 'c' },
    ]);
  });

  it('gives leftover cents to the first participant when the payer is not a participant', () => {
    const result = allocate({
      amount: 10000,
      mode: TripShareMode.EQUAL,
      payerGroupTravelerIds: ['z'],
      people: people(['a', 'b', 'c']),
    });

    expect(result.map((row) => row.part)).toEqual([3334, 3333, 3333]);
  });

  it('splits an installment plan of 4200.00 by 3 into 1400.00', () => {
    const result = allocate({
      amount: 420000,
      mode: TripShareMode.EQUAL,
      payerGroupTravelerIds: [],
      people: people(['a', 'b', 'c']),
    });

    expect(result.map((row) => row.part)).toEqual([140000, 140000, 140000]);
  });

  it('follows weights (a child counts 0.5)', () => {
    const result = allocate({
      amount: 10000,
      mode: TripShareMode.WEIGHTS,
      payerGroupTravelerIds: [],
      people: [
        { position: 0, travelerId: 'a', weight: 1 },
        { position: 1, travelerId: 'b', weight: 1 },
        { position: 2, travelerId: 'c', weight: 0.5 },
      ],
    });

    expect(result.map((row) => row.part)).toEqual([4000, 4000, 2000]);
    expect(result.reduce((sum, row) => sum + row.part, 0)).toBe(10000);
  });

  it('uses the typed amounts when they close', () => {
    const result = allocate({
      amount: 10000,
      mode: TripShareMode.AMOUNTS,
      payerGroupTravelerIds: [],
      people: [
        { amount: 7000, position: 0, travelerId: 'a' },
        { amount: 3000, position: 1, travelerId: 'b' },
      ],
    });

    expect(result.map((row) => row.part)).toEqual([7000, 3000]);
  });

  it('treats stored amounts as weights when the target amount changed', () => {
    const result = allocate({
      amount: 20000,
      mode: TripShareMode.AMOUNTS,
      payerGroupTravelerIds: [],
      people: [
        { amount: 7000, position: 0, travelerId: 'a' },
        { amount: 3000, position: 1, travelerId: 'b' },
      ],
    });

    expect(result.map((row) => row.part)).toEqual([14000, 6000]);
  });

  it('splits a negative amount (a refund) so each share goes down', () => {
    const result = allocate({
      amount: -10000,
      mode: TripShareMode.EQUAL,
      payerGroupTravelerIds: [],
      people: people(['a', 'b', 'c']),
    });

    expect(result.map((row) => row.part)).toEqual([-3334, -3333, -3333]);
    expect(result.reduce((sum, row) => sum + row.part, 0)).toBe(-10000);
  });
});

describe('checkShare', () => {
  const base = { amount: 10000, validTravelerIds: ['a', 'b'] };

  it('refuses no participants', () => {
    expect(checkShare({ ...base, mode: TripShareMode.EQUAL, people: [] })).toEqual({
      code: 'SHARE_NO_PARTICIPANTS',
    });
  });

  it('refuses a person that is not a traveler', () => {
    expect(
      checkShare({ ...base, mode: TripShareMode.EQUAL, people: [{ travelerId: 'x' }] }),
    ).toEqual({ code: 'SHARE_TRAVELER_INVALID' });
  });

  it('refuses amounts that do not close, with expected and actual', () => {
    expect(
      checkShare({
        ...base,
        mode: TripShareMode.AMOUNTS,
        people: [
          { amount: 6000, travelerId: 'a' },
          { amount: 3000, travelerId: 'b' },
        ],
      }),
    ).toEqual({ actual: 9000, code: 'SHARE_AMOUNTS_MISMATCH', expected: 10000 });
  });

  it('refuses weights outside 0.1 to 99.9', () => {
    expect(
      checkShare({
        ...base,
        mode: TripShareMode.WEIGHTS,
        people: [{ travelerId: 'a', weight: 0.05 }],
      }),
    ).toEqual({ code: 'SHARE_TRAVELER_INVALID' });
  });

  it('accepts a valid equal share', () => {
    expect(
      checkShare({
        ...base,
        mode: TripShareMode.EQUAL,
        people: [{ travelerId: 'a' }, { travelerId: 'b' }],
      }),
    ).toBeNull();
  });
});

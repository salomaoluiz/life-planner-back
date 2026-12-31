import { ExpirationRules } from '@stock/domain/service/LotExpiration';

import { plan } from './index';

const TODAY = new Date('2026-12-25T00:00:00.000Z');
const RULES: ExpirationRules = { warnDaysClosed: 3, warnDaysOpened: 2 };
function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

describe('RoutineConsumePlan', () => {
  it('SHOULD take valid lots first and an expired lot last', () => {
    const result = plan(
      [
        { expirationDate: day('2026-12-01'), id: 'expired', quantity: 500 },
        { expirationDate: day('2027-03-01'), id: 'valid', quantity: 100 },
      ],
      200,
      RULES,
      TODAY,
    );

    expect(result).toEqual({
      consumed: 200,
      steps: [
        { expired: false, lotId: 'valid', quantity: 100 },
        { expired: true, lotId: 'expired', quantity: 100 },
      ],
    });
  });

  it('SHOULD take an open lot before a closed one', () => {
    const result = plan(
      [
        { expirationDate: day('2027-01-01'), id: 'closed', quantity: 5 },
        { expirationDate: day('2027-02-01'), id: 'open', openedAt: day('2026-12-20'), quantity: 5 },
      ],
      6,
      RULES,
      TODAY,
    );

    expect(result.steps.map((step) => step.lotId)).toEqual(['open', 'closed']);
  });

  it('SHOULD take from expired lots when every lot is expired, oldest first', () => {
    const result = plan(
      [
        { expirationDate: day('2026-12-20'), id: 'b', quantity: 1 },
        { expirationDate: day('2026-12-10'), id: 'a', quantity: 1 },
      ],
      2,
      RULES,
      TODAY,
    );

    expect(result.steps.map((step) => [step.lotId, step.expired])).toEqual([
      ['a', true],
      ['b', true],
    ]);
  });

  it('SHOULD consume only what exists and never throw', () => {
    expect(plan([{ id: 'a', quantity: 20 }], 50, RULES, TODAY)).toEqual({
      consumed: 20,
      steps: [{ expired: false, lotId: 'a', quantity: 20 }],
    });
  });

  it('SHOULD plan nothing without stock', () => {
    expect(plan([{ id: 'a', quantity: 0 }], 5, RULES, TODAY)).toEqual({ consumed: 0, steps: [] });
  });

  it('SHOULD keep milli precision', () => {
    expect(plan([{ id: 'a', quantity: 0.3 }], 0.1 + 0.2, RULES, TODAY).consumed).toBe(0.3);
  });

  it('SHOULD break ties between expired lots by id, skip empty lots AND stop once the request is met', () => {
    const result = plan(
      [
        { expirationDate: day('2026-12-10'), id: 'b', quantity: 2 },
        { expirationDate: day('2026-12-10'), id: 'a', quantity: 2 },
        { expirationDate: day('2026-12-01'), id: 'empty', quantity: 0 },
        { expirationDate: day('2026-12-11'), id: 'c', quantity: 2 },
      ],
      3,
      RULES,
      TODAY,
    );

    expect(result.steps).toEqual([
      { expired: true, lotId: 'a', quantity: 2 },
      { expired: true, lotId: 'b', quantity: 1 },
    ]);
  });

  it('SHOULD put an expired lot with a derived expiration before one that cannot expire', () => {
    const result = plan(
      [
        { id: 'open-never', openedAt: day('2026-12-01'), quantity: 1 },
        { expirationDate: day('2026-12-02'), id: 'dated', quantity: 1 },
      ],
      2,
      { ...RULES, openedShelfLifeDays: 5 },
      TODAY,
    );

    expect(result.steps.map((step) => step.lotId)).toEqual(['dated', 'open-never']);
    expect(result.consumed).toBe(2);
  });
});

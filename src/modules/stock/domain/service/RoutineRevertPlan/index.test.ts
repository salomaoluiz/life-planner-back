import { plan } from './index';

describe('RoutineRevertPlan', () => {
  it('SHOULD add each movement back to its lot, once per lot', () => {
    expect(
      plan(
        [
          { lotId: 'a', quantity: -0.2 },
          { lotId: 'a', quantity: -0.1 },
          { lotId: 'b', quantity: -1 },
        ],
        [
          { id: 'a', quantity: 0.5 },
          { id: 'b', quantity: 0 },
        ],
      ),
    ).toEqual({
      lotUpdates: [
        { id: 'a', quantity: 0.8 },
        { id: 'b', quantity: 1 },
      ],
      restored: [
        { lotId: 'a', quantity: 0.2 },
        { lotId: 'a', quantity: 0.1 },
        { lotId: 'b', quantity: 1 },
      ],
    });
  });

  it('SHOULD skip a lot that no longer exists', () => {
    expect(plan([{ lotId: 'gone', quantity: -1 }], [{ id: 'a', quantity: 3 }])).toEqual({
      lotUpdates: [],
      restored: [],
    });
  });
});

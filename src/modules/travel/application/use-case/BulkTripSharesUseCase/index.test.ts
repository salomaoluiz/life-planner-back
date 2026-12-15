import { TripShareTargetKind } from '@travel/domain/enum';

import { owners, setup, splitSpies, viewTargetFixture } from './index.mocks';

function tx(id: string) {
  return { id, kind: TripShareTargetKind.TRANSACTION };
}
const finance = {
  blocked: [],
  missingRate: [],
  targets: [
    viewTargetFixture({ id: 'a' }),
    viewTargetFixture({ id: 'b' }),
    viewTargetFixture({ id: 'whole', kind: TripShareTargetKind.SPLIT, partCount: 2 }),
    viewTargetFixture({ id: 'p1', parentSplitId: 'whole' }),
  ],
};
const base = { accessibleOwners: owners, finance, tripId: 'trip-1', userId: 'user-1' };

describe('execute', () => {
  it('SHOULD split the chosen targets equally among every traveler AND skip unknown ids', async () => {
    const result = await setup.execute({
      ...base,
      action: 'EQUAL_ALL',
      refs: [tx('a'), tx('zzz')],
    });

    expect(result).toEqual({ changed: 1 });
    expect(splitSpies.writeShares.mock.calls[0][1].upserts).toEqual([
      expect.objectContaining({
        mode: 'EQUAL',
        people: [
          { amount: null, travelerId: 'tr-1', weight: null },
          { amount: null, travelerId: 'tr-2', weight: null },
        ],
        state: 'SHARED',
        target: tx('a'),
      }),
    ]);
  });

  it('SHOULD mark every target without a split as ours with the filter, taking a split whole', async () => {
    splitSpies.findShares.mockResolvedValue([
      { id: 's', mode: null, people: [], state: 'OURS', target: tx('b'), tripId: 'trip-1' },
    ]);

    const result = await setup.execute({ ...base, action: 'OURS', filter: 'UNDECIDED' });

    expect(result).toEqual({ changed: 2 });
    expect(
      splitSpies.writeShares.mock.calls[0][1].upserts.map(
        (item: { target: { id: string } }) => item.target.id,
      ),
    ).toEqual(['a', 'whole']);
  });

  it('SHOULD send targets back to without split', async () => {
    const result = await setup.execute({ ...base, action: 'UNDECIDED', refs: [tx('a'), tx('b')] });

    expect(result).toEqual({ changed: 2 });
    expect(splitSpies.writeShares).toHaveBeenCalledWith(
      'trip-1',
      { deletes: [tx('a'), tx('b')], upserts: [] },
      'user-1',
    );
  });

  it('SHOULD skip a part whose whole split is shared AND a whole with a shared part', async () => {
    splitSpies.findShares.mockResolvedValue([
      {
        id: 's',
        mode: null,
        people: [],
        state: 'OURS',
        target: { id: 'whole', kind: 'SPLIT' },
        tripId: 'trip-1',
      },
    ]);

    await expect(setup.execute({ ...base, action: 'OURS', refs: [tx('p1')] })).resolves.toEqual({
      changed: 0,
    });

    splitSpies.findShares.mockResolvedValue([
      { id: 's', mode: null, people: [], state: 'OURS', target: tx('p1'), tripId: 'trip-1' },
    ]);

    await expect(
      setup.execute({
        ...base,
        action: 'OURS',
        refs: [{ id: 'whole', kind: TripShareTargetKind.SPLIT }],
      }),
    ).resolves.toEqual({ changed: 0 });
  });

  it('SHOULD refuse more than 200 targets', async () => {
    const refs = Array.from({ length: 201 }, (_, index) => tx(`t${index}`));

    await expect(setup.execute({ ...base, action: 'OURS', refs })).rejects.toMatchObject({
      response: { code: 'SPLIT_BULK_LIMIT' },
    });
  });
});

import { NotFoundException } from '@nestjs/common';

import { TripShareMode, TripShareState, TripShareTargetKind } from '@travel/domain/enum';

import { owners, setup, splitSpies, viewTargetFixture } from './index.mocks';

const base = {
  accessibleOwners: owners,
  blocked: ['transfer-1'],
  missingRate: [],
  state: TripShareState.SHARED,
  target: { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION },
  targets: [viewTargetFixture()],
  tripId: 'trip-1',
  userId: 'user-1',
};
const people = [
  { amount: null, travelerId: 'tr-1', weight: null },
  { amount: null, travelerId: 'tr-2', weight: null },
];

describe('execute', () => {
  it('SHOULD store an equal share AND prune the targets no longer linked first', async () => {
    splitSpies.writeShares.mockResolvedValue([{ id: 'share-1' }]);

    const result = await setup.execute({ ...base, mode: TripShareMode.EQUAL, people });

    expect(splitSpies.pruneShares).toHaveBeenCalledWith('trip-1', [
      { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION },
    ]);
    expect(splitSpies.writeShares).toHaveBeenCalledWith(
      'trip-1',
      {
        deletes: [],
        upserts: [{ mode: 'EQUAL', people, state: 'SHARED', target: base.target }],
      },
      'user-1',
    );
    expect(result).toEqual({ id: 'share-1' });
  });

  it('SHOULD mark a target as ours without mode or people', async () => {
    splitSpies.writeShares.mockResolvedValue([{ id: 'share-1' }]);

    await setup.execute({ ...base, people, state: TripShareState.OURS });

    expect(splitSpies.writeShares.mock.calls[0][1].upserts[0]).toEqual({
      mode: null,
      people: [],
      state: 'OURS',
      target: base.target,
    });
  });

  it('SHOULD refuse amounts that do not close with expected and actual', async () => {
    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.AMOUNTS,
        people: [
          { amount: 6000, travelerId: 'tr-1', weight: null },
          { amount: 3000, travelerId: 'tr-2', weight: null },
        ],
      }),
    ).rejects.toMatchObject({
      response: { actual: 9000, code: 'SHARE_AMOUNTS_MISMATCH', expected: 10000 },
    });
  });

  it('SHOULD refuse no participants AND a person that is not a traveler', async () => {
    await expect(
      setup.execute({ ...base, mode: TripShareMode.EQUAL, people: [] }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_NO_PARTICIPANTS' } });
    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people: [{ amount: null, travelerId: 'stranger', weight: null }],
      }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_TRAVELER_INVALID' } });
  });

  it('SHOULD refuse a transfer with SHARE_TARGET_NOT_ALLOWED AND answer 404 for an unlinked id', async () => {
    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people,
        target: { id: 'transfer-1', kind: TripShareTargetKind.TRANSACTION },
      }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_TARGET_NOT_ALLOWED' } });
    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people,
        target: { id: 'nope', kind: TripShareTargetKind.TRANSACTION },
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse sharing a split whole when a part is shared AND a part when the whole is', async () => {
    const whole = viewTargetFixture({ id: 'split-1', kind: TripShareTargetKind.SPLIT });
    const part = viewTargetFixture({ id: 'part-1', parentSplitId: 'split-1' });

    splitSpies.findShares.mockResolvedValue([
      {
        id: 's',
        mode: 'EQUAL',
        people,
        state: 'SHARED',
        target: { id: 'part-1', kind: 'TRANSACTION' },
        tripId: 'trip-1',
      },
    ]);

    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people,
        target: { id: 'split-1', kind: TripShareTargetKind.SPLIT },
        targets: [whole, part],
      }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_SPLIT_CONFLICT' } });

    splitSpies.findShares.mockResolvedValue([
      {
        id: 's',
        mode: 'EQUAL',
        people,
        state: 'SHARED',
        target: { id: 'split-1', kind: 'SPLIT' },
        tripId: 'trip-1',
      },
    ]);

    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people,
        target: { id: 'part-1', kind: TripShareTargetKind.TRANSACTION },
        targets: [whole, part],
      }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_SPLIT_CONFLICT' } });
  });

  it('SHOULD send a guest expense to its own route', async () => {
    await expect(
      setup.execute({
        ...base,
        mode: TripShareMode.EQUAL,
        people,
        target: { id: 'ge-1', kind: TripShareTargetKind.GUEST_EXPENSE },
      }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_TARGET_NOT_ALLOWED' } });
  });
});

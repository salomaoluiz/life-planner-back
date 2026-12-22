import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { assertDeadline, assertGoalTargets, assertNameFree, loadGoal } from './index';
import {
  accountOf,
  assetFigure,
  owners,
  repositories,
  resetRepositories,
  TODAY,
} from './index.mocks';

beforeEach(resetRepositories);

describe('loadGoal', () => {
  it('SHOULD return a readable goal AND answer 404 for one the caller cannot read', async () => {
    await expect(
      loadGoal(repositories.goals as never, owners, 'goal-1', false),
    ).resolves.toMatchObject({ id: 'goal-1' });

    repositories.goals.findGoalById.mockResolvedValueOnce(buildGoal({ ownerId: 'other' }));
    await expect(
      loadGoal(repositories.goals as never, owners, 'goal-1', false),
    ).rejects.toBeInstanceOf(NotFoundException);
    repositories.goals.findGoalById.mockResolvedValueOnce(undefined);
    await expect(
      loadGoal(repositories.goals as never, owners, 'none', false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse a write on an archived family (AC 15)', async () => {
    const family = { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' };

    repositories.goals.findGoalById.mockResolvedValue(
      buildGoal({ owner: OwnerType.FAMILY, ownerId: 'family-1' }),
    );

    await expect(
      loadGoal(repositories.goals as never, [family], 'goal-1', false),
    ).resolves.toBeDefined();
    await expect(
      loadGoal(repositories.goals as never, [family], 'goal-1', true),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

describe('assertDeadline', () => {
  it('SHOULD accept this month up to 30 years ahead', () => {
    expect(() => assertDeadline('2026-12', TODAY)).not.toThrow();
    expect(() => assertDeadline('2056-12', TODAY)).not.toThrow();
  });

  it.each(['2026-11', '2057-01'])('SHOULD refuse %s with GOAL_DEADLINE_INVALID', (month) => {
    expect(() => assertDeadline(month, TODAY)).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'GOAL_DEADLINE_INVALID' }),
      }),
    );
  });
});

describe('assertNameFree', () => {
  const owned = [
    buildGoal({ name: 'Emergência' }),
    buildGoal({ archivedAt: new Date(), id: 'g2', name: 'Old' }),
  ];

  it('SHOULD refuse a name used by an active goal, ignoring case and accents', () => {
    expect(() => assertNameFree(owned, 'emergencia')).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'GOAL_NAME_TAKEN' }) }),
    );
  });

  it('SHOULD accept the name of an archived goal AND the same goal being edited', () => {
    expect(() => assertNameFree(owned, 'old')).not.toThrow();
    expect(() => assertNameFree(owned, 'Emergência', 'goal-1')).not.toThrow();
  });
});

describe('assertGoalTargets', () => {
  const base = {
    accessibleOwners: owners,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
    today: TODAY,
  };
  function deps() {
    return {
      accounts: repositories.accounts as never,
      external: repositories.external as never,
    };
  }
  function code(value: string) {
    return expect.objectContaining({ response: expect.objectContaining({ code: value }) });
  }

  it('SHOULD accept active BRL accounts and assets of the owner', async () => {
    repositories.external.assetFigures.mockResolvedValue([assetFigure()]);

    await expect(
      assertGoalTargets(deps(), {
        ...base,
        originAccountId: 'account-origin',
        sources: [...base.sources, { assetId: 'asset-1', kind: 'ASSET' as const }],
      }),
    ).resolves.toBeUndefined();
  });

  it.each([
    ['another owner', { ownerId: 'other' }],
    ['an archived account', { status: 'ARCHIVED' }],
    ['a dollar account', { currency: 'USD' }],
  ])('SHOULD refuse %s as a source with GOAL_SOURCE_INVALID', async (_name, patch) => {
    repositories.accounts.findAccountsByIds.mockResolvedValue([accountOf(patch)]);

    await expect(assertGoalTargets(deps(), base)).rejects.toEqual(code('GOAL_SOURCE_INVALID'));
  });

  it('SHOULD refuse an archived or foreign asset AND the same source twice', async () => {
    repositories.external.assetFigures.mockResolvedValue([assetFigure({ archived: true })]);
    const withAsset = { ...base, sources: [{ assetId: 'asset-1', kind: 'ASSET' as const }] };

    await expect(assertGoalTargets(deps(), withAsset)).rejects.toEqual(code('GOAL_SOURCE_INVALID'));

    repositories.external.assetFigures.mockResolvedValue([assetFigure({ ownerId: 'other' })]);
    await expect(assertGoalTargets(deps(), withAsset)).rejects.toEqual(code('GOAL_SOURCE_INVALID'));
    await expect(
      assertGoalTargets(deps(), { ...base, sources: [...base.sources, ...base.sources] }),
    ).rejects.toEqual(code('GOAL_SOURCE_INVALID'));
  });

  it('SHOULD not ask a source that is already on the goal to be active again', async () => {
    repositories.accounts.findAccountsByIds.mockResolvedValue([accountOf({ status: 'ARCHIVED' })]);

    await expect(
      assertGoalTargets(deps(), {
        ...base,
        keep: { accountIds: ['account-savings'], assetIds: [] },
      }),
    ).resolves.toBeUndefined();
  });

  it('SHOULD refuse an origin that is a source AND an origin of another owner', async () => {
    await expect(
      assertGoalTargets(deps(), { ...base, originAccountId: 'account-savings' }),
    ).rejects.toEqual(code('GOAL_ORIGIN_IS_SOURCE'));

    repositories.accounts.findAccountsByIds.mockImplementation(async (ids: string[]) =>
      ids.map((id) => accountOf({ id, ownerId: id === 'account-origin' ? 'other' : 'user-1' })),
    );
    await expect(
      assertGoalTargets(deps(), { ...base, originAccountId: 'account-origin' }),
    ).rejects.toEqual(code('GOAL_ORIGIN_INVALID'));
  });
});

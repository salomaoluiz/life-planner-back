import { Test } from '@nestjs/testing';

import { MaterializeGoalItemsUseCase } from '@finance/application/use-case/MaterializeGoalItemsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { EnvService } from '@shared/infra/env/env.service';

import { GOAL_ITEMS_GATE_CLOCK, GoalItemsGate } from './index';

const owner = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const envMock = { financeGoalGateTtlMs: 60000 };
const versions = { findVersions: jest.fn() };
const materialize = { execute: jest.fn() };
let now = 1000;
let setup: GoalItemsGate;

beforeEach(async () => {
  jest.clearAllMocks();
  now = 1000;
  envMock.financeGoalGateTtlMs = 60000;
  versions.findVersions.mockImplementation(async (owners: unknown[]) => owners.map(() => 5));
  materialize.execute.mockResolvedValue({ created: 0, ownerIds: ['user-1'] });

  const module = await Test.createTestingModule({
    providers: [
      GoalItemsGate,
      { provide: EnvService, useValue: envMock },
      { provide: 'IFinanceOwnerVersionRepository', useValue: versions },
      { provide: MaterializeGoalItemsUseCase, useValue: materialize },
      { provide: GOAL_ITEMS_GATE_CLOCK, useValue: () => now },
    ],
  }).compile();

  setup = module.get(GoalItemsGate);
});

it('SHOULD run for an unknown owner AND skip while the version is the same and the TTL is open', async () => {
  await setup.run([owner], '2026-12-03');
  await setup.run([owner], '2026-12-03');

  expect(materialize.execute).toHaveBeenCalledTimes(1);
  expect(materialize.execute).toHaveBeenCalledWith({ owners: [owner], today: '2026-12-03' });
});

it('SHOULD run again WHEN the finance data version changed (a transfer was deleted) or the TTL expired', async () => {
  await setup.run([owner], '2026-12-03');
  versions.findVersions.mockResolvedValue([6]);
  await setup.run([owner], '2026-12-03');
  expect(materialize.execute).toHaveBeenCalledTimes(2);

  now += 61000;
  await setup.run([owner], '2026-12-03');
  expect(materialize.execute).toHaveBeenCalledTimes(3);
});

it('SHOULD not even read the version of an owner known to hold no goal', async () => {
  materialize.execute.mockResolvedValue({ created: 0, ownerIds: [] });

  await setup.run([owner], '2026-12-03');
  versions.findVersions.mockClear();
  await setup.run([owner], '2026-12-03');

  expect(versions.findVersions).not.toHaveBeenCalled();
  expect(materialize.execute).toHaveBeenCalledTimes(1);
});

it('SHOULD run every time WHEN the TTL is 0 AND ignore archived families', async () => {
  envMock.financeGoalGateTtlMs = 0;

  await setup.run([owner, { ...family, archived: true }], '2026-12-03');
  await setup.run([owner], '2026-12-03');

  expect(materialize.execute).toHaveBeenCalledTimes(2);
  expect(materialize.execute).toHaveBeenNthCalledWith(1, { owners: [owner], today: '2026-12-03' });
  expect(versions.findVersions).not.toHaveBeenCalled();
  await expect(setup.run([{ ...family, archived: true }])).resolves.toBeUndefined();
  expect(materialize.execute).toHaveBeenCalledTimes(2);
});

it('SHOULD share one run between concurrent reads of the same owners', async () => {
  let release: ((value: { created: number; ownerIds: string[] }) => void) | undefined;

  materialize.execute.mockReturnValue(
    new Promise((resolve) => {
      release = resolve;
    }),
  );

  const first = setup.run([owner], '2026-12-03');
  const second = setup.run([owner], '2026-12-03');

  await new Promise((resolve) => setImmediate(resolve));
  release?.({ created: 0, ownerIds: ['user-1'] });
  await Promise.all([first, second]);

  expect(materialize.execute).toHaveBeenCalledTimes(1);
});

it('SHOULD forget an owner on invalidate', async () => {
  await setup.run([owner], '2026-12-03');
  setup.invalidate(['user-1']);
  await setup.run([owner], '2026-12-03');

  expect(materialize.execute).toHaveBeenCalledTimes(2);
});

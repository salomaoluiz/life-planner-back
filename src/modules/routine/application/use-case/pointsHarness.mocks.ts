import { Test } from '@nestjs/testing';

import {
  pointsRepositorySpies,
  pointsTxSpies,
} from '@routine/domain/entity/mocks/routinePoints.fixture';
import { PointsTx } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The spies the points use case tests share: the repository, the family-lock unit and the family ids each lock was taken on.
export const harness = {
  locks: [] as string[],
  points: pointsRepositorySpies(),
  tx: pointsTxSpies(),
};
export const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
export const caller = { accessibleOwners: owners, userId: 'user-1' };

export async function compile<T>(useCase: new (...args: never[]) => T): Promise<T> {
  jest.resetAllMocks();
  harness.locks.length = 0;
  Object.assign(harness.points, pointsRepositorySpies());
  Object.assign(harness.tx, pointsTxSpies());
  harness.points.withLock.mockImplementation(
    async (familyId: string, work: (unit: PointsTx) => unknown) => {
      harness.locks.push(familyId);

      return work(harness.tx as unknown as PointsTx);
    },
  );

  const module = await Test.createTestingModule({
    providers: [useCase, { provide: 'IRoutinePointsRepository', useValue: harness.points }],
  }).compile();

  return module.get(useCase);
}

// The 4xx/5xx body of a rejected use case: `code`, `details` and the HTTP status.
export async function failure(
  work: Promise<unknown>,
): Promise<{ code?: string; details?: unknown; status?: number }> {
  return work.then(
    () => ({}),
    (error: { getStatus?: () => number; response?: { code?: string; details?: unknown } }) => ({
      code: error.response?.code,
      details: error.response?.details,
      status: error.getStatus?.(),
    }),
  );
}

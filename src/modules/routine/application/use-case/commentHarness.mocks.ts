import { Test } from '@nestjs/testing';

import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { commentRepositorySpies } from '@routine/domain/entity/mocks/routineComment.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import {
  markFixture,
  routineMarkRepositorySpies,
} from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The spies the comment use case tests share: the comment, mark and swap repositories.
export const harness = {
  comments: commentRepositorySpies(),
  marks: routineMarkRepositorySpies(),
  swaps: routineSwapRepositorySpies(),
};
export const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
export const caller = { accessibleOwners: owners, userId: 'user-1' };
// The fixture task is due on Monday, Wednesday and Friday: 2026-12-23 is a Wednesday.
export const DAY = '2026-12-23';
const NAMES: Record<string, string> = { 'user-2': 'Ana' };

export const writeContext = {
  loadMemberIds: async () => ['user-1', 'user-2'],
  loadNames: async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, NAMES[id] ?? null])),
  today: DAY,
};

export async function compile<T>(useCase: new (...args: never[]) => T): Promise<T> {
  jest.resetAllMocks();
  Object.assign(harness.comments, commentRepositorySpies());
  Object.assign(harness.marks, routineMarkRepositorySpies());
  Object.assign(harness.swaps, routineSwapRepositorySpies());
  harness.marks.findTaskForMark.mockResolvedValue({
    routine: routineFixture(),
    task: taskFixture(),
  });
  harness.marks.findTaskMarks.mockResolvedValue([]);
  harness.swaps.findOverridesForTask.mockResolvedValue([]);
  harness.comments.countForOccurrence.mockResolvedValue(0);

  const module = await Test.createTestingModule({
    providers: [
      useCase,
      { provide: 'IRoutineCommentRepository', useValue: harness.comments },
      { provide: 'IRoutineMarkRepository', useValue: harness.marks },
      { provide: 'IRoutineSwapRepository', useValue: harness.swaps },
    ],
  }).compile();

  return module.get(useCase);
}
export function familyContext(): void {
  harness.marks.findTaskForMark.mockResolvedValue({
    routine: routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    task: taskFixture(),
  });
}
export { markFixture, routineFixture, taskFixture };

// The 4xx body of a rejected use case: `code`, `details` and the HTTP status.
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

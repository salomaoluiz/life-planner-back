import { Test } from '@nestjs/testing';

import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { goalFixture, goalRepositorySpies } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The spies the goal use case tests share: the goal and mark repositories and the mark transaction.
export const harness = {
  goals: goalRepositorySpies(),
  marks: routineMarkRepositorySpies(),
  tx: { find: jest.fn() },
};
export const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
// The fixture task is due on Monday, Wednesday and Friday: 2026-12-23 is a Wednesday.
export const DAY = '2026-12-23';
export const clock = { minutes: 600, today: DAY };
export const caller = { accessibleOwners: owners, clock, userId: 'user-1' };

export async function compile<T>(useCase: new (...args: never[]) => T): Promise<T> {
  jest.resetAllMocks();
  Object.assign(harness.goals, goalRepositorySpies());
  Object.assign(harness.marks, routineMarkRepositorySpies());
  harness.tx.find.mockResolvedValue(null);
  harness.marks.findTaskForMark.mockResolvedValue({
    routine: routineFixture(),
    task: goalTask(),
  });
  harness.marks.withTaskLock.mockImplementation(
    async (_taskId: string, work: (unit: MarkTx) => unknown) =>
      work(harness.tx as unknown as MarkTx),
  );

  const module = await Test.createTestingModule({
    providers: [
      useCase,
      { provide: 'IRoutineGoalRepository', useValue: harness.goals },
      { provide: 'IRoutineMarkRepository', useValue: harness.marks },
    ],
  }).compile();

  return module.get(useCase);
}
export function goalTask(overrides: Parameters<typeof taskFixture>[0] = {}) {
  return taskFixture({ goal: goalFixture(), ...overrides });
}

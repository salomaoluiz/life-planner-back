import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

import {
  familyRoutine,
  routineAccessibleOwners,
  routineRepositorySpies,
  routineRow,
} from '@finance/domain/entity/mocks/RoutineLink.fixture';
import { RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { UpdateRoutineRowsTaskUseCase } from './index';

const repository = routineRepositorySpies();
const base = {
  accessibleOwners: routineAccessibleOwners,
  actorUserId: 'user-1',
  routine: familyRoutine,
  rowId: 'row-1',
  taskId: 'task-1' as null | string,
};
let setup: UpdateRoutineRowsTaskUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new UpdateRoutineRowsTaskUseCase(repository as never);
});

describe('UpdateRoutineRowsTaskUseCase (spec 187 rule 13)', () => {
  it('SHOULD set the task AND answer how many rows changed', async () => {
    repository.findRowById.mockResolvedValue(routineRow());
    repository.updateRowTask.mockResolvedValue(1);

    await expect(setup.execute(base)).resolves.toEqual({ updated: 1 });
    expect(repository.updateRowTask).toHaveBeenCalledWith(
      'routine-1',
      'row-1',
      'task-1',
      RoutineUnlinkScope.ALL,
    );
  });

  it('SHOULD clear the task with null and keep the scope of a series row', async () => {
    repository.findRowById.mockResolvedValue(routineRow({ recurrenceId: 'series-1' }));
    repository.updateRowTask.mockResolvedValue(4);

    await expect(
      setup.execute({ ...base, scope: RoutineUnlinkScope.THIS_AND_NEXT, taskId: null }),
    ).resolves.toEqual({ updated: 4 });
    expect(repository.updateRowTask).toHaveBeenCalledWith(
      'routine-1',
      'row-1',
      null,
      RoutineUnlinkScope.THIS_AND_NEXT,
    );
  });

  it('SHOULD answer 404, 403 and 400 as an unlink does', async () => {
    repository.findRowById.mockResolvedValueOnce(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    repository.findRowById.mockResolvedValueOnce(
      routineRow({ owner: OwnerType.USER, ownerId: 'user-2' }),
    );
    await expect(setup.execute(base)).rejects.toBeInstanceOf(ForbiddenException);

    repository.findRowById.mockResolvedValueOnce(routineRow({ installmentPlanId: 'plan-1' }));
    await expect(setup.execute(base)).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.updateRowTask).not.toHaveBeenCalled();
  });
});

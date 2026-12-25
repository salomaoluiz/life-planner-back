import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

import {
  familyRoutine,
  routineAccessibleOwners,
  routineRepositorySpies,
  routineRow,
} from '@finance/domain/entity/mocks/RoutineLink.fixture';
import { RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { UnlinkRowsFromRoutineUseCase } from './index';

const repository = routineRepositorySpies();
const base = {
  accessibleOwners: routineAccessibleOwners,
  actorUserId: 'user-1',
  routine: familyRoutine,
  rowId: 'row-1',
};
let setup: UnlinkRowsFromRoutineUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new UnlinkRowsFromRoutineUseCase(repository as never);
});

describe('UnlinkRowsFromRoutineUseCase (spec 187 rule 12)', () => {
  it('SHOULD unlink a single row whole without a scope', async () => {
    repository.findRowById.mockResolvedValue(routineRow());

    await setup.execute(base);

    expect(repository.unlinkRow).toHaveBeenCalledWith('routine-1', 'row-1', RoutineUnlinkScope.ALL);
  });

  it('SHOULD answer 404 WHEN the row is not linked to this routine', async () => {
    repository.findRowById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.unlinkRow).not.toHaveBeenCalled();
  });

  it('SHOULD answer 400 WHEN a plan or series row comes without scope', async () => {
    repository.findRowById.mockResolvedValue(routineRow({ installmentPlanId: 'plan-1' }));
    await expect(setup.execute(base)).rejects.toBeInstanceOf(BadRequestException);

    repository.findRowById.mockResolvedValue(routineRow({ recurrenceId: 'series-1' }));
    await expect(setup.execute(base)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('SHOULD pass the scope of a plan row', async () => {
    repository.findRowById.mockResolvedValue(routineRow({ installmentPlanId: 'plan-1' }));

    await setup.execute({ ...base, scope: RoutineUnlinkScope.THIS_AND_NEXT });

    expect(repository.unlinkRow).toHaveBeenCalledWith(
      'routine-1',
      'row-1',
      RoutineUnlinkScope.THIS_AND_NEXT,
    );
  });

  it('SHOULD ignore the missing scope of a split part', async () => {
    repository.findRowById.mockResolvedValue(
      routineRow({ recurrenceId: 'series-1', splitId: 'split-1' }),
    );

    await expect(setup.execute(base)).resolves.toBeUndefined();
  });

  it('SHOULD answer 403 for the personal row of another member AND allow its payer', async () => {
    repository.findRowById.mockResolvedValue(
      routineRow({ owner: OwnerType.USER, ownerId: 'user-2' }),
    );

    await expect(setup.execute(base)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(setup.execute({ ...base, actorUserId: 'user-2' })).resolves.toBeUndefined();
  });
});

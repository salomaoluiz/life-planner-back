import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  familyRoutine,
  personalRoutine,
  routineAccessibleOwners,
  routineGroup,
  routineRepositorySpies,
} from '@finance/domain/entity/mocks/RoutineLink.fixture';
import { RoutineGroupType } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { LinkRowsToRoutineUseCase } from './index';

const repository = routineRepositorySpies();
const base = {
  accessibleOwners: routineAccessibleOwners,
  actorUserId: 'user-1',
  routine: familyRoutine,
  taskId: null,
};
const plan = { groupId: 'g1', groupType: RoutineGroupType.INSTALLMENT_PLAN };
let setup: LinkRowsToRoutineUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new LinkRowsToRoutineUseCase(repository as never);
});

describe('LinkRowsToRoutineUseCase (spec 187 rules 2, 5, 13)', () => {
  it('SHOULD link the groups once each AND answer the counts', async () => {
    repository.findGroups.mockResolvedValue([routineGroup({ groupType: plan.groupType })]);
    repository.linkGroups.mockResolvedValue({ linked: 3, moved: 0 });

    await expect(
      setup.execute({ ...base, items: [plan, { ...plan, groupId: 'g1' }], taskId: 'task-1' }),
    ).resolves.toEqual({ linked: 3, moved: 0 });
    expect(repository.findGroups).toHaveBeenCalledWith([plan]);
    expect(repository.linkGroups).toHaveBeenCalledWith('routine-1', 'task-1', [plan]);
  });

  it('SHOULD link a group of another routine AND report it as moved', async () => {
    repository.findGroups.mockResolvedValue([
      routineGroup({ groupType: plan.groupType, routineId: 'routine-9', routineName: 'Other' }),
    ]);
    repository.linkGroups.mockResolvedValue({ linked: 1, moved: 1 });

    await expect(setup.execute({ ...base, items: [plan] })).resolves.toEqual({
      linked: 1,
      moved: 1,
    });
  });

  it('SHOULD answer 404 WHEN a group does not exist', async () => {
    repository.findGroups.mockResolvedValue([]);

    await expect(setup.execute({ ...base, items: [plan] })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.linkGroups).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the whole request listing every reason', async () => {
    repository.findGroups.mockResolvedValue([
      routineGroup({ groupId: 'ok' }),
      routineGroup({ groupId: 'locked', stockPurchase: true }),
      routineGroup({ groupId: 'other', owner: OwnerType.USER, ownerId: 'user-2' }),
      routineGroup({ groupId: 'system', systemRow: true, transfer: true }),
    ]);

    const error = await setup
      .execute({
        ...base,
        items: ['ok', 'locked', 'other', 'system'].map((groupId) => ({
          groupId,
          groupType: RoutineGroupType.SINGLE,
        })),
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toEqual({
      code: 'ROUTINE_LINK_NOT_ALLOWED',
      items: [
        { groupId: 'locked', reason: 'STOCK_PURCHASE' },
        { groupId: 'other', reason: 'OWNER_NOT_ALLOWED' },
        { groupId: 'system', reason: 'SYSTEM_ROW' },
      ],
      message: 'Some transactions cannot be linked to this routine',
      statusCode: 422,
    });
    expect(repository.linkGroups).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a family routine of an archived family', async () => {
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        items: [plan],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repository.findGroups).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a family row for a personal routine', async () => {
    repository.findGroups.mockResolvedValue([routineGroup()]);

    await expect(
      setup.execute({
        ...base,
        items: [{ groupId: 'g1', groupType: RoutineGroupType.SINGLE }],
        routine: personalRoutine,
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

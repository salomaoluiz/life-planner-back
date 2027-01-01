import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, tx } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners, dueDate: '2027-03-12', expenseRowId: 'row-1', taskId: 'task-1' };

describe('SetTaskMarkExpenseRowUseCase', () => {
  it('SHOULD store the row a DONE mark created under the task lock, AND clear it with null', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });

    await setup.execute(input);
    await setup.execute({ ...input, expenseRowId: null });

    expect(spies.withTaskLock).toHaveBeenCalledWith('task-1', expect.any(Function));
    expect(tx.setExpenseRow).toHaveBeenNthCalledWith(1, 'task-1', '2027-03-12', 'row-1');
    expect(tx.setExpenseRow).toHaveBeenNthCalledWith(2, 'task-1', '2027-03-12', null);
  });

  it('SHOULD answer 404 for an unreadable task AND 422 on an archived family', async () => {
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });

    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(tx.setExpenseRow).not.toHaveBeenCalled();
  });
});

import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, tx } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const input = { accessibleOwners, dueDate: '2026-12-21', taskId: 'task-1' };

describe('DeleteTaskMarkUseCase', () => {
  it('SHOULD delete the mark under the task lock AND report it', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    tx.delete.mockResolvedValue(true);

    await expect(setup.execute(input)).resolves.toBe(true);
    expect(spies.withTaskLock).toHaveBeenCalledWith('task-1', expect.any(Function));
    expect(tx.delete).toHaveBeenCalledWith('task-1', '2026-12-21');
  });

  it('SHOULD never reopen or touch a swap request (spec 177 FR 10: undo does not reopen)', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    tx.delete.mockResolvedValue(true);

    await setup.execute(input);

    expect(tx.expireOpenRequests).not.toHaveBeenCalled();
    expect(tx.findOverride).not.toHaveBeenCalled();
  });

  it('SHOULD be idempotent AND skip the date and archive checks', async () => {
    spies.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ archivedAt: new Date() }),
      task: taskFixture({ archivedAt: new Date(), startDate: '2026-12-25' }),
    });
    tx.delete.mockResolvedValue(false);

    await expect(setup.execute({ ...input, dueDate: '2020-01-01' })).resolves.toBe(false);
  });

  it('SHOULD answer 404 for an unreadable task AND 422 on an archived family', async () => {
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });

    spies.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ ownerId: 'other' }),
      task: taskFixture(),
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });

    spies.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
      task: taskFixture(),
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });
    expect(tx.delete).not.toHaveBeenCalled();
  });
});

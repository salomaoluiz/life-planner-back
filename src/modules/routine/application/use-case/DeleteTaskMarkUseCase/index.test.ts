import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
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

    await expect(setup.execute(input)).resolves.toEqual({
      deleted: true,
      expenseRowId: null,
      nextDueDate: null,
      revertGestureId: null,
    });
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

    await expect(setup.execute({ ...input, dueDate: '2020-01-01' })).resolves.toEqual({
      deleted: false,
      expenseRowId: null,
      nextDueDate: null,
      revertGestureId: null,
    });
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

describe('DeleteTaskMarkUseCase stock gesture (spec 186)', () => {
  it('SHOULD return the gesture of the deleted mark so its consumption is reverted (AC 162)', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    tx.find.mockResolvedValue(markFixture({ stockGestureId: 'gesture-1' }));
    tx.delete.mockResolvedValue(true);

    await expect(setup.execute(input)).resolves.toMatchObject({
      deleted: true,
      revertGestureId: 'gesture-1',
    });
    expect(tx.find).toHaveBeenCalledWith('task-1', '2026-12-21');
  });
});

describe('DeleteTaskMarkUseCase counting from the last time done (spec 185)', () => {
  const floating = taskFixture({
    frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
    lastDoneBefore: '2026-08-12',
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: '2026-08-12',
  });

  it('SHOULD answer the open date back at the last time done before once the only mark is undone (AC 199)', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: floating });
    tx.delete.mockResolvedValue(true);
    tx.latest.mockResolvedValue(null);

    await expect(setup.execute(input)).resolves.toEqual({
      deleted: true,
      expenseRowId: null,
      nextDueDate: '2026-11-12',
      revertGestureId: null,
    });
  });

  it('SHOULD answer the date counted from the mark before when an older one remains', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: floating });
    tx.delete.mockResolvedValue(true);
    tx.latest.mockResolvedValue({
      ...markFixture({ doneOn: '2026-11-20', dueDate: '2026-11-12' }),
      closedSinceRotation: 0,
    });

    await expect(setup.execute(input)).resolves.toEqual({
      deleted: true,
      expenseRowId: null,
      nextDueDate: '2027-02-20',
      revertGestureId: null,
    });
  });
});

describe('the expense row of the mark (spec 188)', () => {
  it('SHOULD report the finance row the deleted mark created, for the API layer to delete', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    tx.find.mockResolvedValue(markFixture({ expenseRowId: 'row-1' }));
    tx.delete.mockResolvedValue(true);

    await expect(setup.execute(input)).resolves.toMatchObject({
      deleted: true,
      expenseRowId: 'row-1',
    });
  });

  it('SHOULD report no row for a mark that has none (it was made real by hand or there is no plan)', async () => {
    spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task: taskFixture() });
    tx.find.mockResolvedValue(markFixture({ expenseRowId: null }));
    tx.delete.mockResolvedValue(true);

    await expect(setup.execute(input)).resolves.toMatchObject({ expenseRowId: null });
  });
});

import RecurrenceEntityFixture from '@finance/domain/entity/mocks/RecurrenceEntity.fixture';
import { RecurrenceStatus } from '@finance/domain/enum';

import { mocks, setup } from './index.mocks';

function series(id: string, taskId: string, status: RecurrenceStatus) {
  return new RecurrenceEntityFixture()
    .withFields({ id, routineManaged: true, routineTaskId: taskId, status })
    .build();
}

describe('FindManagedRecurrencesByTasksUseCase', () => {
  it('SHOULD make no query WHEN there are no tasks', async () => {
    await expect(setup.execute({ taskIds: [] })).resolves.toEqual(new Map());
    expect(mocks.recurrenceRepository.findManagedByTaskIds).not.toHaveBeenCalled();
  });

  it('SHOULD read ONCE AND give the ACTIVE series over an ended one, else the latest ended (newest first)', async () => {
    mocks.recurrenceRepository.findManagedByTaskIds.mockResolvedValue([
      series('ended-new', 'task-1', RecurrenceStatus.ENDED),
      series('active-1', 'task-1', RecurrenceStatus.ACTIVE),
      series('ended-old', 'task-1', RecurrenceStatus.ENDED),
      series('ended-2-new', 'task-2', RecurrenceStatus.ENDED),
      series('ended-2-old', 'task-2', RecurrenceStatus.ENDED),
    ]);

    const result = await setup.execute({ taskIds: ['task-1', 'task-2', 'task-3'] });

    expect(mocks.recurrenceRepository.findManagedByTaskIds).toHaveBeenCalledTimes(1);
    expect(result.get('task-1')?.id).toBe('active-1');
    expect(result.get('task-2')?.id).toBe('ended-2-new');
    expect(result.has('task-3')).toBe(false);
  });
});

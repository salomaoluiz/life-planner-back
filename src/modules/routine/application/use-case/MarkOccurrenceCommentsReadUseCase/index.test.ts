import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';

import { caller, compile, DAY, harness } from '../commentHarness.mocks';
import { MarkOccurrenceCommentsReadUseCase } from './index';

const newest = new Date('2026-12-23T15:00:00.000Z');

describe('MarkOccurrenceCommentsReadUseCase', () => {
  it('SHOULD clamp the instant to the newest comment', async () => {
    const useCase = await compile(MarkOccurrenceCommentsReadUseCase);

    harness.comments.list.mockResolvedValue([
      commentFixture({ createdAt: new Date('2026-12-23T12:00:00.000Z') }),
      commentFixture({ createdAt: newest, id: 'c2' }),
    ]);
    await useCase.execute({
      ...caller,
      dueDate: DAY,
      lastReadAt: new Date('2027-01-05T00:00:00.000Z'),
      taskId: 'task-1',
    });

    expect(harness.comments.markRead).toHaveBeenCalledWith('task-1', DAY, 'user-1', newest);
  });

  it('SHOULD keep an older instant as it is AND write nothing without comments', async () => {
    const useCase = await compile(MarkOccurrenceCommentsReadUseCase);
    const earlier = new Date('2026-12-23T13:00:00.000Z');

    harness.comments.list.mockResolvedValue([commentFixture({ createdAt: newest })]);
    await useCase.execute({ ...caller, dueDate: DAY, lastReadAt: earlier, taskId: 'task-1' });
    expect(harness.comments.markRead).toHaveBeenCalledWith('task-1', DAY, 'user-1', earlier);

    harness.comments.markRead.mockClear();
    harness.comments.list.mockResolvedValue([]);
    await useCase.execute({ ...caller, dueDate: DAY, lastReadAt: earlier, taskId: 'task-1' });
    expect(harness.comments.markRead).not.toHaveBeenCalled();
  });
});

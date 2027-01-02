import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';

import {
  caller,
  compile,
  DAY,
  failure,
  familyContext,
  harness,
  markFixture,
  routineFixture,
  taskFixture,
} from '../commentHarness.mocks';
import { GetOccurrenceCommentsUseCase } from './index';

const base = { ...caller, dueDate: DAY, taskId: 'task-1', today: DAY };
const read = new Date('2026-12-23T13:00:00.000Z');

describe('GetOccurrenceCommentsUseCase', () => {
  it('SHOULD flag unread only for others newer than the last read, never the own or edited ones', async () => {
    const useCase = await compile(GetOccurrenceCommentsUseCase);

    familyContext();
    harness.comments.findReadAt.mockResolvedValue(read);
    harness.comments.list.mockResolvedValue([
      commentFixture({
        authorId: 'user-2',
        createdAt: new Date('2026-12-23T12:00:00.000Z'),
        id: 'old',
      }),
      commentFixture({
        authorId: 'user-2',
        createdAt: new Date('2026-12-23T12:30:00.000Z'),
        editedAt: new Date('2026-12-23T14:00:00.000Z'),
        id: 'edited',
      }),
      commentFixture({
        authorId: 'user-2',
        createdAt: new Date('2026-12-23T14:00:00.000Z'),
        id: 'new',
      }),
      commentFixture({
        authorId: 'user-1',
        createdAt: new Date('2026-12-23T15:00:00.000Z'),
        id: 'mine',
      }),
    ]);
    const thread = await useCase.execute(base);

    expect(thread.items.map((item) => [item.id, item.unread, item.canEdit])).toEqual([
      ['old', false, false],
      ['edited', false, false],
      ['new', true, false],
      ['mine', false, true],
    ]);
    expect(thread.lastReadAt).toEqual(read);
  });

  it('SHOULD treat everything from others as unread without a read row AND never in a personal routine', async () => {
    const useCase = await compile(GetOccurrenceCommentsUseCase);

    harness.comments.findReadAt.mockResolvedValue(null);
    harness.comments.list.mockResolvedValue([commentFixture({ authorId: 'user-2' })]);

    expect((await useCase.execute(base)).items[0].unread).toBe(false);

    familyContext();
    expect((await useCase.execute(base)).items[0].unread).toBe(true);
  });

  it('SHOULD answer OCCURRENCE_NOT_FOUND for a date that is not commentable and empty', async () => {
    const useCase = await compile(GetOccurrenceCommentsUseCase);

    harness.comments.list.mockResolvedValue([]);
    harness.comments.findReadAt.mockResolvedValue(null);

    expect(await failure(useCase.execute({ ...base, dueDate: '2026-12-22' }))).toMatchObject({
      code: 'OCCURRENCE_NOT_FOUND',
    });
  });

  it('SHOULD keep listing a date with comments that is no longer due AND report the mark and the owner', async () => {
    const useCase = await compile(GetOccurrenceCommentsUseCase);

    harness.comments.findReadAt.mockResolvedValue(null);
    harness.comments.list.mockResolvedValue([commentFixture({ dueDate: '2026-12-22' })]);
    harness.marks.findTaskMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-22', turnUserId: 'user-2' }),
    ]);
    const thread = await useCase.execute({ ...base, dueDate: '2026-12-22' });

    expect(thread.items).toHaveLength(1);
    expect(thread.mark?.dueDate).toBe('2026-12-22');
    expect(thread.occurrenceOwnerId).toBe('user-2');
  });

  it('SHOULD mark an archived routine as read-only with no edit', async () => {
    const useCase = await compile(GetOccurrenceCommentsUseCase);

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ archivedAt: new Date() }),
      task: taskFixture(),
    });
    harness.comments.findReadAt.mockResolvedValue(null);
    harness.comments.list.mockResolvedValue([commentFixture()]);
    const thread = await useCase.execute(base);

    expect(thread.readOnly).toBe(true);
    expect(thread.items[0].canEdit).toBe(false);
  });
});

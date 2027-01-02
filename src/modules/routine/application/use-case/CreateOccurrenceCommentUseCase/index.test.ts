import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';
import { RoutineFrequencyKind } from '@routine/domain/enum';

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
  writeContext,
} from '../commentHarness.mocks';
import { CreateOccurrenceCommentUseCase } from './index';

const base = { ...caller, ...writeContext, body: 'Acabou', dueDate: DAY, taskId: 'task-1' };

describe('CreateOccurrenceCommentUseCase', () => {
  it('SHOULD create a comment on a due date with the author, text and owner', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    harness.comments.create.mockResolvedValue(commentFixture());
    const result = await useCase.execute(base);

    expect(result.item.id).toBe('comment-1');
    expect(harness.comments.create).toHaveBeenCalledWith({
      authorId: 'user-1',
      body: 'Acabou',
      dueDate: DAY,
      mentions: [],
      taskId: 'task-1',
    });
  });

  it('SHOULD refuse a date that is not due, unmarked and uncommented (OCCURRENCE_NOT_FOUND)', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    expect(await failure(useCase.execute({ ...base, dueDate: '2026-12-22' }))).toMatchObject({
      code: 'OCCURRENCE_NOT_FOUND',
      status: 422,
    });
    expect(harness.comments.create).not.toHaveBeenCalled();
  });

  it('SHOULD accept a date that is not due but has a mark', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    harness.marks.findTaskMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-22' })]);
    harness.comments.create.mockResolvedValue(commentFixture());

    await useCase.execute({ ...base, dueDate: '2026-12-22' });

    expect(harness.comments.create).toHaveBeenCalled();
  });

  it('SHOULD refuse a date after today plus 182 days', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture(),
      task: taskFixture({
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: '2027-06-24',
      }),
    });

    expect(await failure(useCase.execute({ ...base, dueDate: '2027-06-24' }))).toMatchObject({
      code: 'OCCURRENCE_NOT_FOUND',
    });
  });

  it('SHOULD refuse an archived routine, a missing task and a routine the caller does not read', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ archivedAt: new Date() }),
      task: taskFixture(),
    });
    expect(await failure(useCase.execute(base))).toMatchObject({ code: 'ROUTINE_ARCHIVED' });

    harness.marks.findTaskForMark.mockResolvedValue(null);
    expect(await failure(useCase.execute(base))).toMatchObject({
      code: 'TASK_NOT_FOUND',
      status: 404,
    });

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ ownerId: 'other' }),
      task: taskFixture(),
    });
    expect(await failure(useCase.execute(base))).toMatchObject({ status: 403 });
  });

  it('SHOULD refuse an invalid text with the reason', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    expect(await failure(useCase.execute({ ...base, body: '  ' }))).toMatchObject({
      code: 'COMMENT_INVALID',
      details: { reason: 'EMPTY' },
    });
    expect(await failure(useCase.execute({ ...base, body: 'a'.repeat(501) }))).toMatchObject({
      details: { reason: 'TOO_LONG' },
    });
  });

  it('SHOULD refuse a mention in a personal routine AND keep the mentions of a family one', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    expect(await failure(useCase.execute({ ...base, body: 'oi @{user-2}' }))).toMatchObject({
      code: 'MENTION_NOT_ALLOWED',
    });

    familyContext();
    harness.comments.create.mockResolvedValue(commentFixture({ mentions: ['user-2'] }));
    await useCase.execute({ ...base, body: 'oi @{user-2} @{user-1}' });

    expect(harness.comments.create).toHaveBeenCalledWith(
      expect.objectContaining({ mentions: ['user-2'] }),
    );
  });

  it('SHOULD refuse the 201st comment (COMMENT_LIMIT)', async () => {
    const useCase = await compile(CreateOccurrenceCommentUseCase);

    harness.comments.countForOccurrence.mockResolvedValue(200);

    expect(await failure(useCase.execute(base))).toMatchObject({
      code: 'COMMENT_LIMIT',
      status: 422,
    });
    expect(harness.comments.create).not.toHaveBeenCalled();
  });
});

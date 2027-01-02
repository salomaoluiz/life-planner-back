import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';

import {
  caller,
  compile,
  failure,
  harness,
  routineFixture,
  taskFixture,
} from '../commentHarness.mocks';
import { DeleteOccurrenceCommentUseCase } from './index';

describe('DeleteOccurrenceCommentUseCase', () => {
  it('SHOULD delete the comment of the author AND return what was removed', async () => {
    const useCase = await compile(DeleteOccurrenceCommentUseCase);

    harness.comments.findById.mockResolvedValue(commentFixture());
    const result = await useCase.execute({ ...caller, commentId: 'comment-1' });

    expect(result).toMatchObject({
      commentId: 'comment-1',
      dueDate: '2026-12-23',
      taskId: 'task-1',
    });
    expect(harness.comments.delete).toHaveBeenCalledWith('comment-1');
  });

  it('SHOULD refuse another author, a missing comment and an archived routine', async () => {
    const useCase = await compile(DeleteOccurrenceCommentUseCase);

    harness.comments.findById.mockResolvedValue(commentFixture({ authorId: 'user-2' }));
    expect(await failure(useCase.execute({ ...caller, commentId: 'comment-1' }))).toMatchObject({
      code: 'NOT_COMMENT_AUTHOR',
      status: 403,
    });

    harness.comments.findById.mockResolvedValue(null);
    expect(await failure(useCase.execute({ ...caller, commentId: 'zz' }))).toMatchObject({
      code: 'COMMENT_NOT_FOUND',
      status: 404,
    });

    harness.comments.findById.mockResolvedValue(commentFixture());
    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ archivedAt: new Date() }),
      task: taskFixture(),
    });
    expect(await failure(useCase.execute({ ...caller, commentId: 'comment-1' }))).toMatchObject({
      code: 'ROUTINE_ARCHIVED',
    });
    expect(harness.comments.delete).not.toHaveBeenCalled();
  });

  it('SHOULD not depend on the marks: deleting a mark never touches comments (no comment call besides the delete)', async () => {
    const useCase = await compile(DeleteOccurrenceCommentUseCase);

    harness.comments.findById.mockResolvedValue(commentFixture());
    await useCase.execute({ ...caller, commentId: 'comment-1' });

    expect(harness.marks.withTaskLock).not.toHaveBeenCalled();
  });
});

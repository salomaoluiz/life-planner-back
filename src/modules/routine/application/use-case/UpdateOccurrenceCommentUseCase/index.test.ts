import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';

import {
  caller,
  compile,
  failure,
  familyContext,
  harness,
  routineFixture,
  taskFixture,
  writeContext,
} from '../commentHarness.mocks';
import { UpdateOccurrenceCommentUseCase } from './index';

const base = { ...caller, ...writeContext, body: 'Novo texto', commentId: 'comment-1' };

describe('UpdateOccurrenceCommentUseCase', () => {
  it('SHOULD set editedAt and report only the newly mentioned ids', async () => {
    const useCase = await compile(UpdateOccurrenceCommentUseCase);

    familyContext();
    harness.comments.findById.mockResolvedValue(commentFixture({ mentions: ['user-2'] }));
    harness.comments.update.mockImplementation(async (_id, input) =>
      commentFixture({ editedAt: input.editedAt, mentions: input.mentions }),
    );
    const result = await useCase.execute({
      ...base,
      body: 'oi @{user-2} @{user-3}',
      loadMemberIds: async () => ['user-1', 'user-2', 'user-3'],
    });

    expect(result.addedMentions).toEqual(['user-3']);
    expect(result.item.editedAt).toBeInstanceOf(Date);
    expect(harness.comments.update).toHaveBeenCalledWith('comment-1', {
      body: 'oi @{user-2} @{user-3}',
      editedAt: expect.any(Date),
      mentions: ['user-2', 'user-3'],
    });
  });

  it('SHOULD answer 404 for a missing comment AND 403 NOT_COMMENT_AUTHOR for another author', async () => {
    const useCase = await compile(UpdateOccurrenceCommentUseCase);

    harness.comments.findById.mockResolvedValue(null);
    expect(await failure(useCase.execute(base))).toMatchObject({
      code: 'COMMENT_NOT_FOUND',
      status: 404,
    });

    harness.comments.findById.mockResolvedValue(commentFixture({ authorId: 'user-2' }));
    expect(await failure(useCase.execute(base))).toMatchObject({
      code: 'NOT_COMMENT_AUTHOR',
      status: 403,
    });
    expect(harness.comments.update).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an archived routine AND an invalid text', async () => {
    const useCase = await compile(UpdateOccurrenceCommentUseCase);

    harness.comments.findById.mockResolvedValue(commentFixture());
    expect(await failure(useCase.execute({ ...base, body: '' }))).toMatchObject({
      code: 'COMMENT_INVALID',
    });

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ archivedAt: new Date() }),
      task: taskFixture(),
    });
    expect(await failure(useCase.execute(base))).toMatchObject({ code: 'ROUTINE_ARCHIVED' });
  });
});

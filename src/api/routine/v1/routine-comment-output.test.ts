import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';

import { toCommentOutput } from './routine-comment-output';

const names = new Map([
  ['user-1', 'Ana'],
  ['user-2', 'Bruno'],
]);

describe('toCommentOutput', () => {
  it('SHOULD omit the absent fields AND keep the flags', () => {
    expect(toCommentOutput(commentFixture(), names, { canEdit: true })).toEqual({
      author: { id: 'user-1', name: 'Ana' },
      body: 'Acabou o saco',
      canEdit: true,
      createdAt: '2026-12-23T12:00:00.000Z',
      id: 'comment-1',
    });
  });

  it('SHOULD add the mentions, the edit instant AND the unread flag', () => {
    const output = toCommentOutput(
      commentFixture({ editedAt: new Date('2026-12-23T13:00:00.000Z'), mentions: ['user-2'] }),
      names,
      { canEdit: false, unread: true },
    );

    expect(output).toMatchObject({
      canEdit: false,
      editedAt: '2026-12-23T13:00:00.000Z',
      mentions: ['user-2'],
      unread: true,
    });
  });

  it('SHOULD drop the author of a former member', () => {
    expect(
      toCommentOutput(commentFixture({ authorId: null }), names, { canEdit: false }),
    ).not.toHaveProperty('author');
    expect(
      toCommentOutput(commentFixture({ authorId: 'ghost' }), names, { canEdit: false }),
    ).not.toHaveProperty('author');
  });
});

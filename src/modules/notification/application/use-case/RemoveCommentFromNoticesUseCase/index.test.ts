import { notices, setup } from './index.mocks';

const now = new Date('2026-12-23T17:00:00.000Z');
function ref(commentIds: string[], locale: 'en-US' | 'pt-BR' = 'pt-BR') {
  return {
    commentIds,
    count: commentIds.length,
    mentioned: false,
    notificationId: 'n1',
    pending: true,
    pushAt: new Date('2026-12-23T17:04:00.000Z'),
    snapshot: {
      actorName: 'Ana',
      commentIds,
      count: commentIds.length,
      description: 'Lixo',
      excerpt: 'x',
      locale,
      taskName: 'Lixo',
      when: 'hoje',
    },
    userId: 'user-2',
  };
}

describe('RemoveCommentFromNoticesUseCase', () => {
  it('SHOULD recompose the notice for the comments left', async () => {
    notices.findPendingCommentNotices.mockResolvedValue([ref(['c1', 'c2', 'c3'])]);

    await expect(setup.execute({ commentId: 'c2', now })).resolves.toBe(1);

    expect(notices.updateCommentNotice).toHaveBeenCalledWith('n1', {
      body: '2 novos comentários em Lixo (hoje)',
      snapshot: expect.objectContaining({ commentIds: ['c1', 'c3'], count: 2 }),
      title: '2 novos comentários em Lixo (hoje)',
    });
  });

  it('SHOULD word the single comment left as a comment in the language of the notice', async () => {
    notices.findPendingCommentNotices.mockResolvedValue([ref(['c1', 'c2'], 'en-US')]);

    await setup.execute({ commentId: 'c2', now });

    expect(notices.updateCommentNotice.mock.calls[0][1].title).toBe(
      'Ana commented on Lixo (hoje): x',
    );
  });

  it('SHOULD delete the notice when no comment is left AND do nothing for a notice already pushed', async () => {
    notices.findPendingCommentNotices.mockResolvedValue([ref(['c1'])]);

    await setup.execute({ commentId: 'c1', now });

    expect(notices.deleteNotice).toHaveBeenCalledWith('n1');

    notices.findPendingCommentNotices.mockResolvedValue([]);
    notices.deleteNotice.mockClear();

    await expect(setup.execute({ commentId: 'c1', now })).resolves.toBe(0);
    expect(notices.deleteNotice).not.toHaveBeenCalled();
  });
});

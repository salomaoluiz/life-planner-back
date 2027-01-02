import { base, comment, notices, now, preferences, setup } from './index.mocks';

const recipient = { disabled: false, mentioned: false, preferences };
function at(minutes: number): Date {
  return new Date(now.getTime() + minutes * 60_000);
}

describe('FoldCommentNoticeUseCase', () => {
  it('SHOULD create the first notice now with the window key, the route AND the snapshot', async () => {
    await expect(setup.execute({ ...base, recipients: [recipient] })).resolves.toBe(1);

    expect(notices.create).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Ana comentou em Lixo (hoje): acabou',
        kind: 'URGENT',
        pushAt: now,
        userId: 'user-2',
      }),
      false,
    );

    const written = notices.create.mock.calls[0][0].items[0];

    expect(written.dedupeKey).toBe(`ROUTINE_COMMENT:t1:2026-12-23:user-2:${now.toISOString()}`);
    expect(written.route).toBe('/routines/today?date=2026-12-23&task=t1&comments=1');
    expect(written.snapshot).toMatchObject({ commentIds: ['c1'], count: 1, locale: 'pt-BR' });
  });

  it('SHOULD word a mention differently', async () => {
    await setup.execute({ ...base, recipients: [{ ...recipient, mentioned: true }] });

    expect(notices.create.mock.calls[0][0].title).toBe('Ana mencionou você em Lixo: acabou');
  });

  it('SHOULD create ONE pending notice at the end of the window for the second comment', async () => {
    notices.findLatestCommentNotice.mockResolvedValue({
      commentIds: ['c0'],
      count: 1,
      mentioned: false,
      notificationId: 'n0',
      pending: false,
      pushAt: at(-1),
      snapshot: {},
      userId: 'user-2',
    });
    await setup.execute({ ...base, recipients: [recipient] });

    expect(notices.create.mock.calls[0][0].pushAt).toEqual(at(4));
  });

  it('SHOULD fold the next comment into the pending notice with the grouped text AND the mention', async () => {
    const pending = {
      commentIds: ['c0', 'c1'],
      count: 2,
      mentioned: false,
      notificationId: 'n1',
      pending: true,
      pushAt: at(4),
      snapshot: {
        actorName: 'Ana',
        description: 'Lixo',
        excerpt: 'x',
        taskName: 'Lixo',
        when: 'hoje',
      },
      userId: 'user-2',
    };

    notices.findLatestCommentNotice.mockResolvedValue(pending);
    await setup.execute({ ...base, comment: { ...comment, id: 'c2' }, recipients: [recipient] });

    expect(notices.create).not.toHaveBeenCalled();
    expect(notices.updateCommentNotice).toHaveBeenCalledWith('n1', {
      body: '3 novos comentários em Lixo (hoje)',
      snapshot: expect.objectContaining({ commentIds: ['c0', 'c1', 'c2'], count: 3 }),
      title: '3 novos comentários em Lixo (hoje)',
    });

    await setup.execute({
      ...base,
      comment: { ...comment, id: 'c3' },
      recipients: [{ ...recipient, mentioned: true }],
    });

    expect(notices.updateCommentNotice.mock.calls[1][1].title).toBe(
      '3 novos comentários em Lixo (hoje), com menção a você',
    );
  });

  it('SHOULD defer the push to the end of the quiet hours', async () => {
    const night = new Date('2026-12-24T01:30:00.000Z'); // 22:30 in Sao Paulo

    await setup.execute({ ...base, now: night, recipients: [recipient] });

    expect(notices.create.mock.calls[0][0].pushAt).toEqual(new Date('2026-12-24T10:00:00.000Z'));
  });

  it('SHOULD create nothing when the type is off or the family switch is off', async () => {
    await expect(
      setup.execute({
        ...base,
        recipients: [
          { ...recipient, disabled: true },
          { ...recipient, preferences: { ...preferences, disabledTypes: ['ROUTINE_COMMENT'] } },
        ],
      }),
    ).resolves.toBe(0);

    expect(notices.findLatestCommentNotice).not.toHaveBeenCalled();
    expect(notices.create).not.toHaveBeenCalled();
  });
});

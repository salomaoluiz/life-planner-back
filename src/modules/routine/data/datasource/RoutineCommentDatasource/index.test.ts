import { setup, spies } from './index.mocks';

function sqlText(call: unknown[]): string {
  const [first] = call as [{ strings?: string[] } | string[]];

  return Array.isArray(first) ? first.join('?') : (first.strings ?? []).join('?');
}
const input = { authorId: 'u1', body: 'oi', dueDate: '2026-12-23', mentions: ['u2'], taskId: 't1' };

describe('RoutineCommentDatasource', () => {
  it('SHOULD count every pair in ONE statement with the viewer read row joined', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([
      { count: 2, due_date: '2026-12-23', task_id: 't1', unread: true },
    ]);
    const rows = await datasource.countByOccurrences(
      [
        { dueDate: '2026-12-23', taskId: 't1' },
        { dueDate: '2026-12-24', taskId: 't2' },
      ],
      'u1',
    );

    expect(rows).toHaveLength(1);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(sqlText(spies.queryRaw.mock.calls[0])).toContain(
      'LEFT JOIN "routine_occurrence_comment_reads"',
    );
    expect(sqlText(spies.queryRaw.mock.calls[0])).toContain('IS DISTINCT FROM');
  });

  it('SHOULD not query without pairs or routines', async () => {
    const datasource = await setup();

    expect(await datasource.countByOccurrences([], 'u1')).toEqual([]);
    expect(await datasource.countByRoutines([])).toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });

  it('SHOULD count the comments of routines in ONE grouped statement', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ count: 3, routine_id: 'r1', task_id: 't1' }]);

    expect(await datasource.countByRoutines(['r1'])).toHaveLength(1);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD lock the task, check the limit AND insert with the mentions', async () => {
    const datasource = await setup();

    spies.commentCount.mockResolvedValue(0);
    spies.commentCreate.mockResolvedValue({ id: 'c1' });

    expect(await datasource.create(input, 200)).toEqual({ id: 'c1' });
    expect(sqlText(spies.queryRaw.mock.calls[0])).toContain('FOR UPDATE');
    expect(spies.commentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          author_id: 'u1',
          mentions: { create: [{ user_id: 'u2' }] },
        }),
      }),
    );
  });

  it('SHOULD answer null and insert nothing at the limit', async () => {
    const datasource = await setup();

    spies.commentCount.mockResolvedValue(200);

    expect(await datasource.create(input, 200)).toBeNull();
    expect(spies.commentCreate).not.toHaveBeenCalled();
  });

  it('SHOULD replace the mentions on update', async () => {
    const datasource = await setup();

    spies.commentUpdate.mockResolvedValue({ id: 'c1' });
    await datasource.update('c1', { body: 'novo', editedAt: new Date(), mentions: ['u3'] });

    expect(spies.mentionDeleteMany).toHaveBeenCalledWith({ where: { comment_id: 'c1' } });
    expect(spies.commentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ body: 'novo' }),
        where: { id: 'c1' },
      }),
    );
  });

  it('SHOULD upsert the read row moving forward with GREATEST', async () => {
    const datasource = await setup();

    await datasource.markRead('t1', '2026-12-23', 'u1', new Date());

    expect(sqlText(spies.executeRaw.mock.calls[0])).toContain('GREATEST');
  });

  it('SHOULD list ordered by creation then id, find, read and delete', async () => {
    const datasource = await setup();

    spies.commentFindMany.mockResolvedValue([]);
    spies.commentFindUnique.mockResolvedValue({ id: 'c1' });
    spies.readFindUnique
      .mockResolvedValueOnce({ last_read_at: new Date(0) })
      .mockResolvedValueOnce(null);
    spies.commentCount.mockResolvedValue(4);

    await datasource.list('t1', '2026-12-23');
    expect(spies.commentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ created_at: 'asc' }, { id: 'asc' }] }),
    );
    expect(await datasource.findById('c1')).toEqual({ id: 'c1' });
    expect(await datasource.findReadAt('t1', '2026-12-23', 'u1')).toEqual(new Date(0));
    expect(await datasource.findReadAt('t1', '2026-12-23', 'u2')).toBeNull();
    expect(await datasource.countForOccurrence('t1', '2026-12-23')).toBe(4);
    await datasource.delete('c1');
    expect(spies.commentDeleteMany).toHaveBeenCalledWith({ where: { id: 'c1' } });
  });

  it('SHOULD delete the read rows of a member inside the family routines', async () => {
    const datasource = await setup();

    await datasource.deleteReadsByMember('f1', 'u1');

    expect(sqlText(spies.executeRaw.mock.calls[0])).toContain(
      'DELETE FROM "routine_occurrence_comment_reads"',
    );
  });
});

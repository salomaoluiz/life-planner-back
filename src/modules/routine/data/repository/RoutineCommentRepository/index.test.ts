import { Test } from '@nestjs/testing';

import { RoutineErrorCode } from '@routine/domain/enum';

import { RoutineCommentRepository } from './index';

const row = {
  author_id: 'u1',
  body: 'oi',
  created_at: new Date('2026-12-23T12:00:00.000Z'),
  due_date: new Date('2026-12-23T00:00:00.000Z'),
  edited_at: null,
  id: 'c1',
  mentions: [],
  task_id: 't1',
};
const datasource = {
  countByOccurrences: jest.fn(),
  countByRoutines: jest.fn(),
  countForOccurrence: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  deleteReadsByMember: jest.fn(),
  findById: jest.fn(),
  findReadAt: jest.fn(),
  list: jest.fn(),
  markRead: jest.fn(),
  update: jest.fn(),
};

async function setup(): Promise<RoutineCommentRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineCommentRepository,
      { provide: 'IRoutineCommentDatasource', useValue: datasource },
    ],
  }).compile();

  return module.get(RoutineCommentRepository);
}

describe('RoutineCommentRepository', () => {
  it('SHOULD keep only the asked pairs in the occurrence counts', async () => {
    const repository = await setup();

    datasource.countByOccurrences.mockResolvedValue([
      { count: 2, due_date: '2026-12-23', task_id: 't1', unread: true },
      { count: 1, due_date: '2026-12-24', task_id: 't1', unread: false },
    ]);
    const counts = await repository.countByOccurrences(
      [{ dueDate: '2026-12-23', taskId: 't1' }],
      'u1',
    );

    expect(Array.from(counts.entries())).toEqual([['t1|2026-12-23', { count: 2, unread: true }]]);
  });

  it('SHOULD total the comments per routine AND task', async () => {
    const repository = await setup();

    datasource.countByRoutines.mockResolvedValue([
      { count: 2, routine_id: 'r1', task_id: 't1' },
      { count: 3, routine_id: 'r1', task_id: 't2' },
    ]);
    const totals = await repository.countByRoutines(['r1']);

    expect(totals.get('r1')?.routine).toBe(5);
    expect(totals.get('r1')?.tasks.get('t2')).toBe(3);
  });

  it('SHOULD create AND map, or refuse at the limit', async () => {
    const repository = await setup();
    const input = { authorId: 'u1', body: 'oi', dueDate: '2026-12-23', mentions: [], taskId: 't1' };

    datasource.create.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    expect((await repository.create(input)).id).toBe('c1');
    expect(datasource.create).toHaveBeenCalledWith(input, 200);
    await expect(repository.create(input)).rejects.toMatchObject({
      code: RoutineErrorCode.COMMENT_LIMIT,
    });
  });

  it('SHOULD delegate the other operations', async () => {
    const repository = await setup();

    datasource.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    datasource.list.mockResolvedValue([row]);
    datasource.update.mockResolvedValue(row);
    datasource.countForOccurrence.mockResolvedValue(3);
    datasource.findReadAt.mockResolvedValue(null);

    expect((await repository.findById('c1'))?.id).toBe('c1');
    expect(await repository.findById('zz')).toBeNull();
    expect(await repository.list('t1', '2026-12-23')).toHaveLength(1);
    expect(
      (await repository.update('c1', { body: 'x', editedAt: new Date(), mentions: [] })).id,
    ).toBe('c1');
    expect(await repository.countForOccurrence('t1', '2026-12-23')).toBe(3);
    expect(await repository.findReadAt('t1', '2026-12-23', 'u1')).toBeNull();
    await repository.delete('c1');
    await repository.markRead('t1', '2026-12-23', 'u1', new Date());
    await repository.deleteReadsByMember('f1', 'u1');
    expect(datasource.delete).toHaveBeenCalledWith('c1');
    expect(datasource.markRead).toHaveBeenCalled();
    expect(datasource.deleteReadsByMember).toHaveBeenCalledWith('f1', 'u1');
  });
});

import { compile, harness } from '../commentHarness.mocks';
import { GetOccurrenceCommentCountsUseCase } from './index';

describe('GetOccurrenceCommentCountsUseCase', () => {
  it('SHOULD read the pairs in ONE call AND force unread false for personal tasks', async () => {
    const useCase = await compile(GetOccurrenceCommentCountsUseCase);

    harness.comments.countByOccurrences.mockResolvedValue(
      new Map([
        ['t1|2026-12-23', { count: 2, unread: true }],
        ['t2|2026-12-23', { count: 1, unread: true }],
      ]),
    );
    const counts = await useCase.execute({
      pairs: [
        { dueDate: '2026-12-23', taskId: 't1' },
        { dueDate: '2026-12-23', taskId: 't2' },
      ],
      personalTaskIds: ['t2'],
      viewerId: 'u1',
    });

    expect(counts.get('t1|2026-12-23')).toEqual({ count: 2, unread: true });
    expect(counts.get('t2|2026-12-23')).toEqual({ count: 1, unread: false });
    expect(harness.comments.countByOccurrences).toHaveBeenCalledTimes(1);
  });

  it('SHOULD not read without pairs', async () => {
    const useCase = await compile(GetOccurrenceCommentCountsUseCase);

    expect((await useCase.execute({ pairs: [], personalTaskIds: [], viewerId: 'u1' })).size).toBe(
      0,
    );
    expect(harness.comments.countByOccurrences).not.toHaveBeenCalled();
  });
});

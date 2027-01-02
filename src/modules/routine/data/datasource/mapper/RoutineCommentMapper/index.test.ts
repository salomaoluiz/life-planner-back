import { CommentRow } from '@routine/data/repository/datasource/IRoutineCommentDatasource';

import { toCommentEntity } from './index';

const row = {
  author_id: 'u1',
  body: 'oi @{u2}',
  created_at: new Date('2026-12-23T12:00:00.000Z'),
  due_date: new Date('2026-12-23T00:00:00.000Z'),
  edited_at: null,
  id: 'c1',
  mentions: [{ comment_id: 'c1', user_id: 'u2' }],
  task_id: 't1',
} as CommentRow;

describe('RoutineCommentMapper', () => {
  it('SHOULD map the row with the date as YYYY-MM-DD AND the mention ids', () => {
    expect(toCommentEntity(row)).toEqual({
      authorId: 'u1',
      body: 'oi @{u2}',
      createdAt: row.created_at,
      dueDate: '2026-12-23',
      editedAt: null,
      id: 'c1',
      mentions: ['u2'],
      taskId: 't1',
    });
  });

  it('SHOULD keep a null author for a former member', () => {
    expect(toCommentEntity({ ...row, author_id: null }).authorId).toBeNull();
  });
});

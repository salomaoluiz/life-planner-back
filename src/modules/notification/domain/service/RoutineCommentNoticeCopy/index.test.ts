import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import { kindOf, RoutineCommentNoticeCopy } from './index';

const base = {
  actorName: 'Ana Souza',
  count: 1,
  excerpt: 'acabou o saco',
  locale: 'pt-BR' as const,
  shortDate: 'qua, 23/12',
  taskName: 'Lixo',
};

describe('RoutineCommentNoticeCopy', () => {
  it('SHOULD word the mention, owner and grouped texts in pt-BR', () => {
    expect(RoutineCommentNoticeCopy.text({ ...base, kind: 'MENTION' }).title).toBe(
      'Ana mencionou você em Lixo: acabou o saco',
    );
    expect(RoutineCommentNoticeCopy.text({ ...base, kind: 'OWNER' }).title).toBe(
      'Ana comentou em Lixo (qua, 23/12): acabou o saco',
    );
    expect(RoutineCommentNoticeCopy.text({ ...base, count: 2, kind: 'GROUPED' }).title).toBe(
      '2 novos comentários em Lixo (qua, 23/12)',
    );
    expect(
      RoutineCommentNoticeCopy.text({ ...base, count: 3, kind: 'GROUPED_MENTION' }).title,
    ).toBe('3 novos comentários em Lixo (qua, 23/12), com menção a você');
  });

  it('SHOULD word the same kinds in en-US', () => {
    const en = { ...base, locale: 'en-US' as const, shortDate: 'Wed 12/23' };

    expect(RoutineCommentNoticeCopy.text({ ...en, kind: 'MENTION' }).body).toBe(
      'Ana mentioned you on Lixo: acabou o saco',
    );
    expect(RoutineCommentNoticeCopy.text({ ...en, kind: 'OWNER' }).body).toBe(
      'Ana commented on Lixo (Wed 12/23): acabou o saco',
    );
    expect(RoutineCommentNoticeCopy.text({ ...en, count: 2, kind: 'GROUPED' }).body).toBe(
      '2 new comments on Lixo (Wed 12/23)',
    );
    expect(RoutineCommentNoticeCopy.text({ ...en, count: 2, kind: 'GROUPED_MENTION' }).body).toBe(
      '2 new comments on Lixo (Wed 12/23), mentioning you',
    );
  });

  it('SHOULD pick the kind from the snapshot AND compose from an item', () => {
    expect(kindOf({})).toBe('OWNER');
    expect(kindOf({ mentioned: true })).toBe('MENTION');
    expect(kindOf({ count: 2 })).toBe('GROUPED');
    expect(kindOf({ count: 2, mentioned: true })).toBe('GROUPED_MENTION');

    const item = {
      snapshot: {
        actorName: 'Ana',
        count: 1,
        excerpt: 'oi',
        mentioned: true,
        taskName: 'Lixo',
        when: '',
      },
    } as unknown as NotificationItemInput;

    expect(RoutineCommentNoticeCopy.fromItem(item, 'en-US').title).toBe(
      'Ana mentioned you on Lixo: oi',
    );
  });
});

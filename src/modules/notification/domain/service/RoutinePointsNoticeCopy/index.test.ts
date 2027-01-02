import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import { monthName, RoutinePointsNoticeCopy } from './index';

function item(snapshot: Partial<NotificationItemInput['snapshot']>): NotificationItemInput {
  return {
    dueDate: '2026-12-24',
    module: 'ROUTINE',
    owner: 'FAMILY',
    ownerId: 'f1',
    route: '/routines/points',
    snapshot: { description: '', ...snapshot },
    sourceId: 'q1:REQUEST',
    state: 'DUE_TODAY',
    type: 'ROUTINE_POINTS',
  } as NotificationItemInput;
}

describe('RoutinePointsNoticeCopy', () => {
  it('SHOULD word a request with the first name, the reward AND the points in both locales', () => {
    const request = item({
      actorName: 'Ana Souza',
      pointsEvent: 'REQUEST',
      pointsValue: 1200,
      rewardName: 'Breakfast in bed',
    });

    expect(RoutinePointsNoticeCopy.text(request, 'en-US').title).toBe(
      'Ana asked for: Breakfast in bed (1,200 points)',
    );
    expect(RoutinePointsNoticeCopy.text(request, 'pt-BR').body).toBe(
      'Ana pediu: Breakfast in bed (1.200 pontos)',
    );
  });

  it('SHOULD word the answers AND add the refuse reason only when there is one', () => {
    const confirmed = item({ actorName: 'Bia', pointsEvent: 'CONFIRMED', rewardName: 'Movie' });
    const refused = item({
      actorName: 'Bia',
      pointsEvent: 'REFUSED',
      refuseReason: 'not today',
      rewardName: 'Movie',
    });

    expect(RoutinePointsNoticeCopy.text(confirmed, 'pt-BR').title).toBe('Bia confirmou: Movie');
    expect(RoutinePointsNoticeCopy.text(refused, 'en-US').title).toBe(
      'Bia refused: Movie · not today',
    );
    expect(
      RoutinePointsNoticeCopy.text(
        item({ actorName: 'Bia', pointsEvent: 'REFUSED', rewardName: 'Movie' }),
        'pt-BR',
      ).title,
    ).toBe('Bia recusou: Movie');
  });

  it('SHOULD word the goal with the month name AND cut a long text', () => {
    const goal = item({
      goalMonth: '2026-12',
      pointsEvent: 'GOAL_REACHED',
      pointsValue: 1500,
      rewardName: 'Dinner out',
    });

    expect(RoutinePointsNoticeCopy.text(goal, 'en-US').title).toBe(
      'Family goal reached: Dinner out (1,500 points in December)',
    );
    expect(RoutinePointsNoticeCopy.text(goal, 'pt-BR').title).toContain('Meta da família batida');
    expect(monthName('2026-12', 'pt-BR')).toBe('dezembro');
    expect(
      RoutinePointsNoticeCopy.text(
        item({ actorName: 'Ana', pointsEvent: 'CONFIRMED', rewardName: 'x'.repeat(400) }),
        'en-US',
      ).title.length,
    ).toBe(120);
  });
});

import { toTemplateEntity, toTemplateTaskEntity } from './index';

const at = new Date('2026-12-24T10:00:00.000Z');

describe('RoutineTemplateMapper', () => {
  it('SHOULD map a template row without exposing columns of the row itself', () => {
    expect(
      toTemplateEntity({
        color: '#B45309',
        created_at: at,
        creator_id: 'u1',
        description: null,
        icon: 'dog',
        id: 'tpl-1',
        name: 'Pet',
        owner: 'FAMILY',
        owner_id: 'f1',
        updated_at: at,
      }),
    ).toEqual({
      color: '#B45309',
      createdAt: at,
      creatorId: 'u1',
      description: null,
      icon: 'dog',
      id: 'tpl-1',
      name: 'Pet',
      owner: 'FAMILY',
      ownerId: 'f1',
      updatedAt: at,
    });
  });

  it('SHOULD map the frequency and time columns of a task row both ways', () => {
    const base = {
      day_period: null,
      frequency_interval: null,
      frequency_kind: 'ONCE',
      frequency_unit: null,
      id: 'k-1',
      name: 'Feed',
      notes: null,
      position: 2,
      template_id: 'tpl-1',
      time_kind: 'ANY',
      time_of_day: null,
      times_per_week: null,
      weekdays: null,
      weight: 3,
    } as const;

    expect(toTemplateTaskEntity(base)).toEqual({
      frequency: { kind: 'ONCE' },
      name: 'Feed',
      notes: null,
      position: 2,
      time: { kind: 'ANY' },
      weight: 3,
    });
    expect(
      toTemplateTaskEntity({
        ...base,
        day_period: null,
        frequency_interval: 1,
        frequency_kind: 'INTERVAL',
        frequency_unit: 'WEEK',
        time_kind: 'EXACT',
        time_of_day: new Date('1970-01-01T20:30:00.000Z'),
        weekdays: 5,
      }),
    ).toMatchObject({
      frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3] },
      time: { kind: 'EXACT', time: '20:30' },
    });
  });
});

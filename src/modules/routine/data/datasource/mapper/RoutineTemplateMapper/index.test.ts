import { templateTaskData, toTemplateEntity, toTemplateTaskEntity } from './index';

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
      goal_amount: null,
      goal_step: null,
      goal_unit: null,
      goal_unit_label: null,
      id: 'k-1',
      maintenance: null,
      name: 'Feed',
      notes: null,
      position: 2,
      room_name: null,
      schedule_mode: 'CALENDAR',
      template_id: 'tpl-1',
      time_kind: 'ANY',
      time_of_day: null,
      times_per_week: null,
      weekdays: null,
      weight: 3,
    } as const;

    expect(toTemplateTaskEntity(base)).toEqual({
      frequency: { kind: 'ONCE' },
      goal: null,
      maintenance: null,
      name: 'Feed',
      notes: null,
      position: 2,
      room: null,
      scheduleMode: 'CALENDAR',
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

  it('SHOULD map the room name, the mode and the maintenance choice both ways (spec 185)', () => {
    const task = toTemplateTaskEntity({
      day_period: null,
      frequency_interval: 6,
      frequency_kind: 'INTERVAL',
      frequency_unit: 'MONTH',
      goal_amount: null,
      goal_step: null,
      goal_unit: null,
      goal_unit_label: null,
      id: 'k-2',
      maintenance: false,
      name: 'Change the refill',
      notes: null,
      position: 0,
      room_name: 'Kitchen',
      schedule_mode: 'FROM_LAST_DONE',
      template_id: 'tpl-1',
      time_kind: 'ANY',
      time_of_day: null,
      times_per_week: null,
      weekdays: null,
      weight: 2,
    });

    expect(task).toMatchObject({
      maintenance: false,
      room: 'Kitchen',
      scheduleMode: 'FROM_LAST_DONE',
    });
    expect(templateTaskData([task], 'tpl-1')[0]).toMatchObject({
      maintenance: false,
      room_name: 'Kitchen',
      schedule_mode: 'FROM_LAST_DONE',
    });
  });
});

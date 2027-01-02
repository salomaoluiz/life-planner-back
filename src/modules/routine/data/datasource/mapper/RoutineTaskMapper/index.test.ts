import { Prisma } from '@db/client';
import { RoutineTaskRow } from '@routine/data/repository/datasource/IRoutineDatasource';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

import {
  frequencyColumns,
  fromDay,
  fromTimeColumn,
  timeColumns,
  toArchivedView,
  toDay,
  toTaskEntity,
  toTimeColumn,
} from './index';

const at = new Date('2026-12-21T10:00:00.000Z');

function row(overrides: Partial<RoutineTaskRow> = {}): RoutineTaskRow {
  return {
    archived_at: null,
    assignees: [{ user_id: 'u2' }, { user_id: 'u1' }],
    assignment_mode: 'ASSIGNEES',
    created_at: at,
    creator_id: 'u1',
    day_period: null,
    end_date: null,
    frequency_interval: 1,
    frequency_kind: 'INTERVAL',
    frequency_unit: 'WEEK',
    goal_amount: null,
    goal_step: null,
    goal_unit: null,
    goal_unit_label: null,
    id: 't-1',
    last_done_before: null,
    maintenance: null,
    name: 'Trash',
    notes: null,
    room_id: null,
    rotation: null,
    routine_id: 'r-1',
    schedule_changed_on: null,
    schedule_mode: 'CALENDAR',
    start_date: new Date('2026-12-21T00:00:00.000Z'),
    stock_items: [],
    stock_mode: 'AUTO',
    time_kind: 'EXACT',
    time_of_day: new Date('1970-01-01T20:00:00.000Z'),
    times_per_week: null,
    updated_at: at,
    weekdays: 21,
    weight: 2,
    ...overrides,
  };
}

describe('RoutineTaskMapper', () => {
  it('SHOULD map a rotation with the members ordered by position, tolerant to gaps', () => {
    expect(
      toTaskEntity(
        row({
          assignees: [],
          assignment_mode: 'ROTATION',
          rotation: {
            anchor_date: new Date('2026-12-21T00:00:00.000Z'),
            anchor_position: 1,
            created_at: at,
            members: [
              { position: 5, task_id: 't-1', user_id: 'u3' },
              { position: 0, task_id: 't-1', user_id: 'u1' },
              { position: 2, task_id: 't-1', user_id: 'u2' },
            ],
            task_id: 't-1',
            unit: 'WEEK',
            updated_at: at,
          },
        }),
      ),
    ).toMatchObject({
      assigneeIds: [],
      assignmentMode: 'ROTATION',
      rotation: {
        anchorDate: '2026-12-21',
        anchorPosition: 1,
        memberIds: ['u1', 'u2', 'u3'],
        unit: 'WEEK',
      },
    });
  });

  it('SHOULD map the goal columns to a goal (spec 191) or null', () => {
    expect(toTaskEntity(row()).goal).toBeNull();
    expect(
      toTaskEntity(
        row({
          goal_amount: new Prisma.Decimal('2.5'),
          goal_step: new Prisma.Decimal('0.5'),
          goal_unit: 'KM',
        }),
      ).goal,
    ).toEqual({ amountCents: 250, stepCents: 50, unit: 'KM', unitLabel: null });
  });

  it('SHOULD map scheduleChangedOn to a day or null', () => {
    expect(toTaskEntity(row()).scheduleChangedOn).toBeNull();
    expect(
      toTaskEntity(row({ schedule_changed_on: new Date('2026-12-10T00:00:00.000Z') }))
        .scheduleChangedOn,
    ).toBe('2026-12-10');
  });

  it('SHOULD map an archived task view with frequency, time and dates', () => {
    expect(
      toArchivedView({
        ...row({ schedule_changed_on: new Date('2026-12-10T00:00:00.000Z') }),
        archived_at: at,
      }),
    ).toEqual({
      archivedAt: at,
      endDate: null,
      frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
      id: 't-1',
      name: 'Trash',
      scheduleChangedOn: '2026-12-10',
      startDate: '2026-12-21',
      time: { kind: 'EXACT', time: '20:00' },
    });
  });

  it('SHOULD map a task without a rotation to null AND the ASSIGNEES mode', () => {
    expect(toTaskEntity(row())).toMatchObject({ assignmentMode: 'ASSIGNEES', rotation: null });
  });

  it('SHOULD convert days and times', () => {
    expect(fromDay(toDay('2026-12-21'))).toBe('2026-12-21');
    expect(fromTimeColumn(toTimeColumn('08:05'))).toBe('08:05');
  });

  it('SHOULD map a weekly EXACT task (mask to ISO list, sorted assignees)', () => {
    expect(toTaskEntity(row())).toMatchObject({
      assigneeIds: ['u1', 'u2'],
      endDate: null,
      frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
      startDate: '2026-12-21',
      time: { kind: 'EXACT', time: '20:00' },
    });
  });

  it('SHOULD map every weekday bit', () => {
    for (let day = 1; day <= 7; day += 1) {
      const mapped = toTaskEntity(row({ weekdays: 1 << (day - 1) }));

      expect(mapped.frequency).toMatchObject({ weekdays: [day] });
    }
  });

  it('SHOULD map the other frequency and time shapes', () => {
    expect(
      toTaskEntity(
        row({
          day_period: 'MORNING',
          end_date: new Date('2027-01-31T00:00:00.000Z'),
          frequency_unit: 'MONTH',
          time_kind: 'PERIOD',
          time_of_day: null,
          weekdays: null,
        }),
      ),
    ).toMatchObject({
      endDate: '2027-01-31',
      frequency: { kind: 'INTERVAL', unit: 'MONTH' },
      time: { kind: 'PERIOD', period: 'MORNING' },
    });
    expect(
      toTaskEntity(
        row({
          frequency_interval: null,
          frequency_kind: 'TIMES_PER_WEEK',
          frequency_unit: null,
          time_kind: 'ANY',
          time_of_day: null,
          times_per_week: 2,
          weekdays: null,
        }),
      ),
    ).toMatchObject({
      frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
      time: { kind: 'ANY' },
    });
    expect(
      toTaskEntity(
        row({
          frequency_interval: null,
          frequency_kind: 'ONCE',
          frequency_unit: null,
          weekdays: null,
        }),
      ).frequency,
    ).toEqual({ kind: 'ONCE' });
  });

  it('SHOULD write the columns of each frequency kind', () => {
    expect(
      frequencyColumns({
        interval: 2,
        kind: 'INTERVAL' as never,
        unit: 'WEEK' as never,
        weekdays: [1, 7],
      }),
    ).toEqual({
      frequency_interval: 2,
      frequency_kind: 'INTERVAL',
      frequency_unit: 'WEEK',
      times_per_week: null,
      weekdays: 65,
    });
    expect(
      frequencyColumns({ interval: 3, kind: 'INTERVAL' as never, unit: 'DAY' as never }),
    ).toMatchObject({
      weekdays: null,
    });
    expect(frequencyColumns({ kind: 'TIMES_PER_WEEK' as never, timesPerWeek: 3 })).toMatchObject({
      frequency_interval: null,
      times_per_week: 3,
    });
    expect(frequencyColumns({ kind: 'ONCE' as never })).toMatchObject({ frequency_unit: null });
  });

  it('SHOULD write the columns of each time kind', () => {
    expect(timeColumns({ kind: 'EXACT' as never, time: '20:00' })).toEqual({
      day_period: null,
      time_kind: 'EXACT',
      time_of_day: new Date('1970-01-01T20:00:00.000Z'),
    });
    expect(timeColumns({ kind: 'PERIOD' as never, period: 'EVENING' as never })).toEqual({
      day_period: 'EVENING',
      time_kind: 'PERIOD',
      time_of_day: null,
    });
    expect(timeColumns({ kind: 'ANY' as never })).toEqual({
      day_period: null,
      time_kind: 'ANY',
      time_of_day: null,
    });
  });

  it('SHOULD map the weight (default 2) to the entity', () => {
    expect(toTaskEntity(row()).weight).toBe(2);
    expect(toTaskEntity(row({ weight: 5 })).weight).toBe(5);
  });

  it('SHOULD map the room, the schedule mode, the last done day and the maintenance choice (spec 185)', () => {
    expect(toTaskEntity(row())).toMatchObject({
      lastDoneBefore: null,
      maintenance: null,
      roomId: null,
      scheduleMode: 'CALENDAR',
    });
    expect(
      toTaskEntity(
        row({
          last_done_before: new Date('2026-08-12T00:00:00.000Z'),
          maintenance: false,
          room_id: 'room-1',
          schedule_mode: 'FROM_LAST_DONE',
        }),
      ),
    ).toMatchObject({
      lastDoneBefore: '2026-08-12',
      maintenance: false,
      roomId: 'room-1',
      scheduleMode: 'FROM_LAST_DONE',
    });
  });

  it('SHOULD store a floating WEEK interval with NULL weekdays AND read it back as no fixed days', () => {
    const frequency: TaskFrequency = {
      interval: 2,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [],
    };

    expect(frequencyColumns(frequency)).toEqual({
      frequency_interval: 2,
      frequency_kind: 'INTERVAL',
      frequency_unit: 'WEEK',
      times_per_week: null,
      weekdays: null,
    });
    expect(toTaskEntity(row({ frequency_interval: 2, weekdays: null })).frequency).toEqual(
      frequency,
    );
  });

  it('SHOULD map the stock mode AND the links (Decimal to number, in the order read)', () => {
    const entity = toTaskEntity(
      row({
        stock_items: [
          {
            created_at: at,
            item_id: 'i-1',
            position: 0,
            quantity: new Prisma.Decimal('0.200'),
            task_id: 't-1',
            unit: 'kilogram',
            updated_at: at,
          },
          {
            created_at: at,
            item_id: 'i-2',
            position: 1,
            quantity: new Prisma.Decimal('2'),
            task_id: 't-1',
            unit: 'unit',
            updated_at: at,
          },
        ],
        stock_mode: 'ASK',
      }),
    );

    expect(entity.stockMode).toBe('ASK');
    expect(entity.stockLinks).toEqual([
      { itemId: 'i-1', position: 0, quantity: 0.2, unit: 'kilogram' },
      { itemId: 'i-2', position: 1, quantity: 2, unit: 'unit' },
    ]);
  });

  it('SHOULD default to AUTO with no links', () => {
    expect(toTaskEntity(row())).toMatchObject({ stockLinks: [], stockMode: 'AUTO' });
  });
});

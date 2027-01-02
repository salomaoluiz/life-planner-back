import { Prisma } from '@db/client';
import {
  fromDecimal,
  goalColumns,
  toDecimal,
  toGoal,
  toGoalDay,
} from '@routine/data/datasource/mapper/RoutineGoalMapper';
import { RoutineGoalUnit } from '@routine/domain/enum';

describe('RoutineGoalMapper', () => {
  it('converts numeric to hundredths and back without drift', () => {
    expect(fromDecimal(new Prisma.Decimal('2.80'))).toBe(280);
    expect(fromDecimal('0.10') + fromDecimal('0.20')).toBe(30);
    expect(toDecimal(250)).toBe('2.50');
  });

  it('reads and writes the four goal columns together', () => {
    const goal = toGoal({
      goal_amount: new Prisma.Decimal('8'),
      goal_step: new Prisma.Decimal('1'),
      goal_unit: 'GLASSES',
      goal_unit_label: null,
    });

    expect(goal).toEqual({
      amountCents: 800,
      stepCents: 100,
      unit: RoutineGoalUnit.GLASSES,
      unitLabel: null,
    });
    expect(goalColumns(goal)).toEqual({
      goal_amount: '8.00',
      goal_step: '1.00',
      goal_unit: 'GLASSES',
      goal_unit_label: null,
    });
    expect(goalColumns(null).goal_amount).toBeNull();
    expect(
      toGoal({ goal_amount: null, goal_step: null, goal_unit: null, goal_unit_label: null }),
    ).toBeNull();
  });

  it('maps a goal day row', () => {
    expect(
      toGoalDay({
        due_date: new Date('2027-01-04T00:00:00.000Z'),
        entry_count: 2,
        goal_amount: new Prisma.Decimal('8'),
        goal_unit: 'GLASSES',
        goal_unit_label: null,
        last_logged_at: null,
        task_id: 'task-1',
        total: new Prisma.Decimal('3.5'),
      }),
    ).toMatchObject({ dueDate: '2027-01-04', goalCents: 800, totalCents: 350 });
  });
});

import { RoutineErrorCode, RoutineGoalUnit } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { applyTemplateTasks, TemplateTaskInput } from './index';

const day = { interval: 1, kind: 'INTERVAL', unit: 'DAY' };
const any = { kind: 'ANY' };
function input(name: string, extra: Partial<TemplateTaskInput> = {}): TemplateTaskInput {
  return {
    frequency: day,
    name,
    time: any,
    ...extra,
  };
}
const base = {
  duplicates: 'FAIL' as const,
  existingNames: [] as string[],
  ownerType: OwnerType.FAMILY,
  today: '2026-12-24',
};

describe('applyTemplateTasks', () => {
  it('SHOULD start every task today with no end date, assignees or rotation', () => {
    const { writes } = applyTemplateTasks({ ...base, tasks: [input('A', { notes: ' ' })] });

    expect(writes).toEqual([
      {
        assigneeIds: [],
        endDate: null,
        frequency: { interval: 1, kind: 'INTERVAL', unit: 'DAY' },
        name: 'A',
        notes: null,
        startDate: '2026-12-24',
        time: { kind: 'ANY' },
      },
    ]);
    expect(writes[0]).not.toHaveProperty('rotation');
  });

  it('SHOULD drop a personal weight without throwing and keep the family one', () => {
    const personal = applyTemplateTasks({
      ...base,
      ownerType: OwnerType.USER,
      tasks: [input('A', { weight: 7 })],
    });
    const family = applyTemplateTasks({ ...base, tasks: [input('A', { weight: 4 })] });

    expect(personal.writes[0]).not.toHaveProperty('weight');
    expect(family.writes[0].weight).toBe(4);
    expect(() => applyTemplateTasks({ ...base, tasks: [input('A', { weight: 7 })] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.WEIGHT_INVALID }),
    );
  });

  it('SHOULD keep a monthly interval as it is', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      tasks: [input('A', { frequency: { interval: 1, kind: 'INTERVAL', unit: 'MONTH' } })],
    });

    expect(writes[0].frequency).toEqual({ interval: 1, kind: 'INTERVAL', unit: 'MONTH' });
  });

  it('SHOULD refuse a repeated name when failing and a bad frequency', () => {
    expect(() => applyTemplateTasks({ ...base, tasks: [input('A'), input('a ')] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.TASK_NAME_TAKEN }),
    );
    expect(() =>
      applyTemplateTasks({ ...base, tasks: [input('A', { frequency: { kind: 'X' } })] }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.FREQUENCY_INVALID }));
  });

  it('SHOULD skip existing and repeated names when skipping, writing the first occurrence', () => {
    const { skipped, writes } = applyTemplateTasks({
      ...base,
      duplicates: 'SKIP',
      existingNames: ['Clean the bathrooms', 'DÚST'],
      tasks: [
        input('Clean the bathrooms'),
        input('Dust'),
        input('Mop'),
        input('mop'),
        input('Vacuum'),
      ],
    });

    expect(writes.map((write) => write.name)).toEqual(['Mop', 'Vacuum']);
    expect(skipped).toEqual(['Clean the bathrooms', 'Dust', 'mop']);
  });

  it('SHOULD answer nothing to add only when skipping', () => {
    expect(() =>
      applyTemplateTasks({
        ...base,
        duplicates: 'SKIP',
        existingNames: ['A'],
        tasks: [input('A')],
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.ROUTINE_TEMPLATE_NOTHING_TO_ADD }));
  });

  it('SHOULD refuse past the capacity with string details and pass at the ceiling', () => {
    const four = ['A', 'B', 'C', 'D'].map((name) => input(name));

    expect(() =>
      applyTemplateTasks({ ...base, capacity: { count: 98, limit: 100 }, tasks: four }),
    ).toThrow(
      expect.objectContaining({
        code: RoutineErrorCode.TASK_LIMIT,
        details: { adding: '4', count: '98', limit: '100' },
      }),
    );
    expect(
      applyTemplateTasks({ ...base, capacity: { count: 98, limit: 100 }, tasks: four.slice(0, 2) })
        .writes,
    ).toHaveLength(2);
  });
});

describe('applyTemplateTasks rooms (spec 185)', () => {
  const rooms = [{ id: 'room-cozinha', name: 'Cozinha' }];

  it('SHOULD reuse a room by name key AND create the missing ones once, with the suggestion color and icon', () => {
    const { roomsToCreate, writes } = applyTemplateTasks({
      ...base,
      rooms,
      tasks: [
        input('A', { room: 'cozinha' }),
        input('B', { room: 'Garage' }),
        input('C', { room: 'Garagem' }),
        input('D', { room: 'garage' }),
        input('E', { room: 'Escritório' }),
        input('F'),
      ],
    });

    expect(writes[0]).toMatchObject({ roomId: 'room-cozinha' });
    expect(writes[1].newRoom).toEqual({ color: '#475467', icon: 'garage', name: 'Garage' });
    expect(writes[3].newRoom).toBe(writes[1].newRoom);
    expect(writes[4].newRoom).toEqual({ color: '#475467', icon: 'home', name: 'Escritório' });
    expect(writes[5]).not.toHaveProperty('roomId');
    expect(roomsToCreate.map((room) => room.name)).toEqual(['Garage', 'Garagem', 'Escritório']);
  });

  it('SHOULD leave the task with no room at the limit AND not throw', () => {
    const full = Array.from({ length: 50 }, (_, index) => ({ id: `r${index}`, name: `R${index}` }));
    const { roomsToCreate, writes } = applyTemplateTasks({
      ...base,
      rooms: full,
      tasks: [input('A', { room: 'New' }), input('B', { room: 'R3' })],
    });

    expect(roomsToCreate).toEqual([]);
    expect(writes[0]).not.toHaveProperty('newRoom');
    expect(writes[0]).not.toHaveProperty('roomId');
    expect(writes[1]).toMatchObject({ roomId: 'r3' });
  });

  it('SHOULD not create the room of a skipped duplicate', () => {
    const { roomsToCreate } = applyTemplateTasks({
      ...base,
      duplicates: 'SKIP',
      existingNames: ['A'],
      tasks: [input('A', { room: 'Garage' }), input('B')],
    });

    expect(roomsToCreate).toEqual([]);
  });

  it('SHOULD carry the mode and the maintenance choice AND parse the floating frequency', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      tasks: [
        input('A', {
          frequency: { interval: 2, kind: 'INTERVAL', unit: 'WEEK' },
          maintenance: false,
          scheduleMode: 'FROM_LAST_DONE' as never,
        }),
      ],
    });

    expect(writes[0]).toMatchObject({
      frequency: { interval: 2, unit: 'WEEK', weekdays: [] },
      maintenance: false,
      scheduleMode: 'FROM_LAST_DONE',
      startDate: '2026-12-24',
    });
    expect(() =>
      applyTemplateTasks({
        ...base,
        tasks: [
          input('B', { frequency: { kind: 'ONCE' }, scheduleMode: 'FROM_LAST_DONE' as never }),
        ],
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.SCHEDULE_MODE_NOT_ALLOWED }));
  });

  it('SHOULD ignore a stock mode or links sent with a template task (spec 186 AC 175)', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      tasks: [
        input('Feed', { stockItems: [{ itemId: 'i1', quantity: 1 }], stockMode: 'ASK' } as never),
      ],
    });

    expect(writes[0]).not.toHaveProperty('stockMode');
    expect(writes[0]).not.toHaveProperty('stockItems');
  });
});

describe('applyTemplateTasks goal (spec 191)', () => {
  const goal = { amount: 8, unit: RoutineGoalUnit.GLASSES };
  const stored = {
    amountCents: 800,
    stepCents: 100,
    unit: RoutineGoalUnit.GLASSES,
    unitLabel: null,
  };

  it('SHOULD copy the goal to a personal target', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      ownerType: OwnerType.USER,
      tasks: [input('Water', { goal })],
    });

    expect(writes[0].goal).toEqual(stored);
  });

  it('SHOULD drop the goal silently on a family target', () => {
    const { writes } = applyTemplateTasks({ ...base, tasks: [input('Water', { goal })] });

    expect(writes[0]).not.toHaveProperty('goal');
  });

  it('SHOULD drop the goal of a ONCE task on a personal target', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      ownerType: OwnerType.USER,
      tasks: [input('Once', { frequency: { kind: 'ONCE' }, goal })],
    });

    expect(writes[0]).not.toHaveProperty('goal');
  });

  it('SHOULD refuse an invalid goal on an allowed frequency', () => {
    expect(() =>
      applyTemplateTasks({
        ...base,
        ownerType: OwnerType.USER,
        tasks: [input('Water', { goal: { amount: 1.5, unit: RoutineGoalUnit.GLASSES } })],
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.GOAL_INVALID }));
  });
});

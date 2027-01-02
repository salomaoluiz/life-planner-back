import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineGoalUnit, RoutineScheduleMode, RoutineStockMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { templateTasksFromRoutine } from './index';

describe('templateTasksFromRoutine', () => {
  const tasks = [
    taskFixture({ id: 't1', name: 'b second', weight: 4 }),
    taskFixture({ id: 't2', name: 'A first', notes: 'note', weight: 3 }),
    taskFixture({ id: 't3', name: 'Ágil third', weight: 5 }),
    taskFixture({ archivedAt: new Date(), id: 't4', name: 'Archived' }),
  ];

  it('SHOULD give a personal routine the default weight whatever the tasks held', () => {
    const result = templateTasksFromRoutine({ ownerType: OwnerType.USER, tasks });

    expect(result.map((task) => task.weight)).toEqual([2, 2, 2]);
  });

  it('SHOULD keep the weights of a family routine and drop archived tasks', () => {
    const result = templateTasksFromRoutine({ ownerType: OwnerType.FAMILY, tasks });

    expect(result.map((task) => [task.name, task.weight])).toEqual([
      ['A first', 3],
      ['Ágil third', 5],
      ['b second', 4],
    ]);
  });

  it('SHOULD number the positions and copy the notes, frequency and time', () => {
    const result = templateTasksFromRoutine({ ownerType: OwnerType.USER, tasks });

    expect(result.map((task) => task.position)).toEqual([0, 1, 2]);
    expect(result[0]).toMatchObject({
      frequency: tasks[1].frequency,
      notes: 'note',
      time: tasks[1].time,
    });
    expect(result[0]).not.toHaveProperty('startDate');
  });

  it('SHOULD order tasks with the same name by id', () => {
    const result = templateTasksFromRoutine({
      ownerType: OwnerType.USER,
      tasks: [
        taskFixture({ id: 'b', name: 'Same', notes: 'second' }),
        taskFixture({ id: 'a', name: 'Same', notes: 'first' }),
      ],
    });

    expect(result.map((task) => task.notes)).toEqual(['first', 'second']);
  });
});

describe('templateTasksFromRoutine rooms (spec 185)', () => {
  it('SHOULD copy the room name, the mode and the choice AND never the last time done', () => {
    const [result] = templateTasksFromRoutine({
      ownerType: OwnerType.USER,
      rooms: [{ id: 'room-1', name: 'Kitchen' }],
      tasks: [
        taskFixture({
          lastDoneBefore: '2026-08-12',
          maintenance: false,
          roomId: 'room-1',
          scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        }),
      ],
    });

    expect(result).toMatchObject({
      maintenance: false,
      room: 'Kitchen',
      scheduleMode: 'FROM_LAST_DONE',
    });
    expect(result).not.toHaveProperty('lastDoneBefore');
  });

  it('SHOULD store no room for a task without one', () => {
    expect(
      templateTasksFromRoutine({ ownerType: OwnerType.USER, tasks: [taskFixture()] })[0].room,
    ).toBeNull();
  });

  it('SHOULD drop the stock mode and the links (spec 186 AC 175)', () => {
    const linked = taskFixture({
      id: 't9',
      name: 'Feed',
      stockLinks: [{ itemId: 'i1', position: 0, quantity: 1, unit: 'unit' }],
      stockMode: RoutineStockMode.ASK,
    });
    const [result] = templateTasksFromRoutine({ ownerType: OwnerType.USER, tasks: [linked] });

    expect(result).not.toHaveProperty('stockMode');
    expect(result).not.toHaveProperty('stockLinks');
  });
});

describe('templateTasksFromRoutine goal (spec 191)', () => {
  const goal = { amountCents: 800, stepCents: 100, unit: RoutineGoalUnit.GLASSES, unitLabel: null };

  it('SHOULD copy the goal of a personal routine', () => {
    const result = templateTasksFromRoutine({
      ownerType: OwnerType.USER,
      tasks: [taskFixture({ goal })],
    });

    expect(result[0].goal).toEqual(goal);
  });

  it('SHOULD give a task without goal a null goal', () => {
    const result = templateTasksFromRoutine({
      ownerType: OwnerType.USER,
      tasks: [taskFixture()],
    });

    expect(result[0].goal).toBeNull();
  });
});

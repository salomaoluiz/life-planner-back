import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { MarkLite } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { buildTaskStats } from '@routine/domain/service/TaskHistoryStats';
import { historyWindow } from '@routine/domain/service/TaskHistoryWindow';

import { setup, spies } from './index.mocks';

const clock = { minutes: 600, today: '2026-12-24' };
const timeZone = 'America/Sao_Paulo';
const routine = routineFixture();
const dailyTask = taskFixture({
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  id: 't-1',
  startDate: '2026-12-15',
});

function mark(taskId: string, dueDate: string): MarkLite {
  return { doneOn: dueDate, dueDate, status: RoutineMarkStatus.DONE, taskId };
}
// Dec 15..23 done except Dec 18 (missed).
function marks(taskId = 't-1'): MarkLite[] {
  const list: MarkLite[] = [];

  for (let day = '2026-12-15'; day <= '2026-12-23'; day = addDays(day, 1)) {
    if (day !== '2026-12-18') {
      list.push(mark(taskId, day));
    }
  }

  return list;
}

describe('GetTasksHistorySummaryUseCase', () => {
  it('SHOULD give the same streak and rate as the history composer, with ONE read', async () => {
    spies.findMarkSummaries.mockResolvedValue(marks());

    const result = await setup.execute({
      archivedTasks: [],
      clock,
      routine,
      tasks: [dailyTask],
      timeZone,
    });
    const window = historyWindow({
      archivedAt: null,
      routineArchivedAt: null,
      scheduleChangedOn: null,
      startDate: dailyTask.startDate,
      timeZone,
      today: clock.today,
    });
    const stats = buildTaskStats({
      clock,
      marks: marks().map((entry) => ({ ...entry }) as never),
      task: dailyTask,
      window,
      withDoers: false,
    });

    expect(spies.findMarkSummaries).toHaveBeenCalledTimes(1);
    expect(spies.findMarkSummaries).toHaveBeenCalledWith({
      floatingTaskIds: [],
      from: '2026-12-15',
      routineId: 'routine-1',
    });
    expect(result.get('t-1')).toEqual({
      rate30: stats?.period.rate,
      streak: stats?.streak.current,
      streakCapped: false,
    });
    expect(result.get('t-1')).toEqual({ rate30: 89, streak: 5, streakCapped: false });
  });

  it('SHOULD give a ONCE task null AND skip the read when nothing else needs it', async () => {
    const once = taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, id: 't-2' });

    const result = await setup.execute({
      archivedTasks: [],
      clock,
      routine,
      tasks: [once],
      timeZone,
    });

    expect(result.get('t-2')).toBeNull();
    expect(spies.findMarkSummaries).not.toHaveBeenCalled();
  });

  it('SHOULD freeze an archived task at its archive date', async () => {
    spies.findMarkSummaries.mockResolvedValue([
      mark('t-9', '2026-11-01'),
      mark('t-9', '2026-11-02'),
      mark('t-9', '2026-11-03'),
    ]);

    const result = await setup.execute({
      archivedTasks: [
        {
          archivedAt: new Date('2026-11-04T15:00:00.000Z'),
          endDate: null,
          frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
          id: 't-9',
          name: 'Old',
          scheduleChangedOn: null,
          startDate: '2026-11-01',
          time: { kind: RoutineTimeKind.ANY },
        },
      ],
      clock,
      routine,
      tasks: [],
      timeZone,
    });

    expect(result.get('t-9')).toEqual({ rate30: 100, streak: 3, streakCapped: false });
  });

  it('SHOULD freeze every task of an archived routine at the routine archive date', async () => {
    spies.findMarkSummaries.mockResolvedValue([
      mark('t-1', '2026-12-15'),
      mark('t-1', '2026-12-16'),
    ]);

    const result = await setup.execute({
      archivedTasks: [],
      clock,
      routine: { ...routine, archivedAt: new Date('2026-12-17T15:00:00.000Z') },
      tasks: [dailyTask],
      timeZone,
    });

    expect(result.get('t-1')).toEqual({ rate30: 100, streak: 2, streakCapped: false });
  });

  it('SHOULD answer zero numbers for a task that has no mark at all', async () => {
    spies.findMarkSummaries.mockResolvedValue([]);

    const result = await setup.execute({
      archivedTasks: [],
      clock,
      routine,
      tasks: [dailyTask],
      timeZone,
    });

    expect(result.get('t-1')).not.toBeNull();
    expect(result.get('t-1')?.streak).toBe(0);
  });
});

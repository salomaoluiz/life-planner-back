import { RecurrenceUnit } from '@finance/domain/enum';

import { mocks, setup } from './index.mocks';

const input = {
  rule: { interval: 6, unit: RecurrenceUnit.MONTH },
  schedule: {
    mode: 'FROM_LAST_DONE' as const,
    openDate: '2027-09-12',
    taskEndDate: null,
    taskStartDate: '2027-01-01',
  },
  taskId: 'task-1',
};

describe('SyncManagedRecurrenceUseCase', () => {
  it('SHOULD write the open position in place with ONE update (same series id)', async () => {
    await setup.execute(input);

    expect(mocks.recurrenceRepository.updateManaged).toHaveBeenCalledTimes(1);
    expect(mocks.recurrenceRepository.updateManaged).toHaveBeenCalledWith({
      id: 'series-1',
      patch: {
        endDate: null,
        firstNumber: 3,
        frequency: { interval: 6, unit: 'MONTH' },
        lastGeneratedNumber: 0,
        nextOccurrenceDate: '2027-09-12',
        skippedNumbers: [7],
        startDate: '2027-09-12',
      },
    });
    expect(mocks.gate.invalidate).toHaveBeenCalledWith(['user-id']);
  });

  it('SHOULD keep the task anchor of a calendar task AND move only the open occurrence', async () => {
    await setup.execute({
      ...input,
      rule: { interval: 1, unit: RecurrenceUnit.MONTH },
      schedule: {
        ...input.schedule,
        mode: 'CALENDAR',
        openDate: '2027-07-01',
        taskStartDate: '2027-01-01',
      },
    });

    expect(mocks.recurrenceRepository.updateManaged.mock.calls[0][0].patch).toMatchObject({
      firstNumber: 1,
      lastGeneratedNumber: 6,
      nextOccurrenceDate: '2027-07-01',
      startDate: '2027-01-01',
    });
  });

  it('SHOULD end the position WHEN the task has no open date AND do nothing without an active plan', async () => {
    await setup.execute({ ...input, schedule: { ...input.schedule, openDate: null } });
    expect(
      mocks.recurrenceRepository.updateManaged.mock.calls[0][0].patch.nextOccurrenceDate,
    ).toBeNull();

    mocks.recurrenceRepository.updateManaged.mockClear();
    mocks.recurrenceRepository.findActiveManagedByTaskId.mockResolvedValue(undefined);
    await setup.execute(input);
    expect(mocks.recurrenceRepository.updateManaged).not.toHaveBeenCalled();
  });
});

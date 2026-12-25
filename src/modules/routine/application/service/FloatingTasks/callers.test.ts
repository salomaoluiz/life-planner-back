// A source-reading coverage test (like scripts/*.reads.test.ts): it needs the file system.
/* eslint-disable no-restricted-imports */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const USE_CASES = join(__dirname, '..', '..', 'use-case');
// The callers that read the marks of tasks and then run the schedule functions: each must attach the floating state.
const CALLERS = [
  'GetDueTimedOccurrencesUseCase',
  'GetMissedStreaksUseCase',
  'GetRoutineBalanceUseCase',
  'GetRoutineDaySummaryForUsersUseCase',
  'GetRoutineDayUseCase',
  'GetRoutineHomeUseCase',
  'GetRoutineNoticesTodayUseCase',
  'GetRoutineOverdueUseCase',
  'GetRoutineReportForUsersUseCase',
  'GetRoutineUpcomingRemindersUseCase',
  'GetRoutineWeekUseCase',
  'GetSwapOptionsUseCase',
  'GetTaskHistoryUseCase',
  'GetTaskTurnsUseCase',
  'GetTasksHistorySummaryUseCase',
  'SetTaskMarkUseCase',
  'SkipTaskMarksBatchUseCase',
  'DeleteTaskMarkUseCase',
];
// Why a file that runs the schedule does not attach by itself.
const ALLOWED: Record<string, string> = {
  GetRoutinePersonReportUseCase: 'loadReport (ReportLoad) attaches',
  GetRoutineReportUseCase: 'loadReport (ReportLoad) attaches and the history is re-attached',
};

describe('callers of the schedule functions', () => {
  it.each(CALLERS)('SHOULD attach the floating state in %s', (name) => {
    expect(readFileSync(join(USE_CASES, name, 'index.ts'), 'utf8')).toContain('attachFloating');
  });

  it('SHOULD attach in the shared report loader and keep the allow-list real', () => {
    expect(readFileSync(join(__dirname, '..', 'ReportLoad', 'index.ts'), 'utf8')).toContain(
      'attachFloating',
    );

    for (const name of Object.keys(ALLOWED)) {
      expect(readdirSync(USE_CASES)).toContain(name);
    }
  });

  it('SHOULD pass the floating ids wherever marks are read', () => {
    for (const name of [...CALLERS, ...Object.keys(ALLOWED)]) {
      const source = readFileSync(join(USE_CASES, name, 'index.ts'), 'utf8');

      if (/\.(findMarks|findReportMarks|findTaskMarks|findMarkSummaries)\(/.test(source)) {
        expect(source).toMatch(/floating(TaskIds)?\b|floating:|markScope/);
      }
    }
  });
});

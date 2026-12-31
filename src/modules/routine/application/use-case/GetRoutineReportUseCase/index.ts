import { Inject } from '@nestjs/common';

import { GetRoutineReportInput, GetRoutineReportSchema } from '@routine/application/dto/Report';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { loadReport } from '@routine/application/service/ReportLoad';
import { formerKeyOf, resolveScope } from '@routine/application/service/ReportScope';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { REPORT_LOOKBACK_MONTHS, RoutineFrequencyKind } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addMonths } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { PersonCard, summarizePeople, UnownedSummary } from '@routine/domain/service/PersonSummary';
import {
  AlertRun,
  alertRuns,
  MissedHighlight,
  mostMissed,
  StreakHighlight,
  topStreaks,
} from '@routine/domain/service/ReportHighlights';
import { reportPeriod, ReportPeriod } from '@routine/domain/service/ReportPeriod';
import {
  buildSeries,
  Overview,
  overviewOf,
  rateDelta,
  RoutineRefLite,
  RoutineRow,
  SeriesBucket,
  summarizeRoutines,
} from '@routine/domain/service/RoutineSummary';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface ReportData {
  fairShare: null | number;
  hasRoutines: boolean;
  highlights: { alerts: AlertRun[]; mostMissed: MissedHighlight[]; streaks: StreakHighlight[] };
  overview: { previous: Overview; rateDelta: null | number } & Overview;
  owners: OwnerAccess[];
  people: ReportPerson[];
  period: ReportPeriod;
  routines: RoutineRow[];
  series: SeriesBucket[];
  today: string;
  unowned: null | UnownedSummary;
}
export interface ReportPerson extends PersonCard {
  // Null for a former member.
  name: null | string;
}

// Spec 183 FR 1-14: the summary report of a period, whole and read-only. Reads: the tasks (archived too), the scalar marks of the
// period and the one before, the overrides and, only when a task qualifies, the 12 months of marks of those candidates.
export class GetRoutineReportUseCase implements UseCaseWithParams<
  GetRoutineReportInput,
  ReportData
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: GetRoutineReportInput): Promise<ReportData> {
    const input = validate(GetRoutineReportSchema, params);
    const { clock, userId } = input;

    return withRoutineErrors(async () => {
      const period = reportPeriod({ kind: input.kind, start: input.start, today: clock.today });
      const scope = resolveScope({
        accessibleOwners: input.accessibleOwners,
        ownerId: input.ownerId,
        userId,
      });
      const loaded = await loadReport({
        clock,
        marks: this.marks,
        owners: scope.owners,
        period,
        readMarks: async (range) => this.marks.findReportMarks(range),
        swaps: this.swaps,
        timeZone: input.timeZone,
        withPrevious: true,
      });
      const memberIds = [
        ...new Set(
          scope.familyIds.flatMap((familyId) => input.memberIdsByFamily.get(familyId) ?? []),
        ),
      ];
      const { fairShare, people, unowned } = summarizePeople({
        entries: loaded.entries,
        familyInScope: scope.familyIds.length > 0,
        formerKeyOf,
        memberIds,
        names: input.names,
        units: loaded.units,
        unownedTasks: loaded.unownedTasks,
        viewerId: userId,
      });
      const overview = overviewOf(loaded.units);
      const previous = overviewOf(loaded.previousUnits);
      const candidates = this.candidates(loaded.tasks, loaded.units);
      const history: ReportMark[] =
        candidates.length === 0
          ? []
          : await this.marks.findReportMarks({
              floatingTaskIds: markScope(candidates).floatingTaskIds,
              from: addMonths(period.countUntil, -REPORT_LOOKBACK_MONTHS),
              taskIds: candidates.map((task) => task.id),
              to: period.countUntil,
            });
      // Spec 185: the streaks of a task counting from the last time done read its whole look-back, so its state is rebuilt.
      const streakTasks = attachFloating(
        candidates.map((task) => ({ ...task, floating: undefined })),
        history,
      );
      const taskNames = new Map(
        loaded.tasks.map((task) => [task.id, { name: task.name, routineId: task.routine.id }]),
      );
      const routines = new Map<string, RoutineRefLite>(
        loaded.tasks.map((task) => [task.routine.id, task.routine]),
      );

      return {
        fairShare,
        hasRoutines: loaded.tasks.length > 0,
        highlights: {
          alerts: alertRuns({
            clock,
            countUntil: period.countUntil,
            marks: history,
            memberIds: new Set(memberIds),
            overrides: loaded.overrides,
            periodStart: period.start,
            tasks: streakTasks,
          }),
          mostMissed: mostMissed(loaded.units, taskNames),
          streaks: topStreaks({
            clock,
            countUntil: period.countUntil,
            current: period.current,
            marks: history,
            tasks: streakTasks,
            timeZone: input.timeZone,
          }),
        },
        overview: { ...overview, previous, rateDelta: rateDelta(overview.rate, previous.rate) },
        owners: scope.owners,
        people: people.map((card) => ({
          ...card,
          name: card.userId === null ? null : (input.names.get(card.userId) ?? null),
        })),
        period,
        routines: summarizeRoutines(loaded.units, routines),
        series: buildSeries(period, loaded.units, period.countUntil),
        today: clock.today,
        unowned,
      };
    });
  }

  // The active repeating tasks with a closed unit in the period (the only ones a streak or an alert can come from).
  private candidates(tasks: DayTask[], units: { taskId: string }[]): DayTask[] {
    const withUnits = new Set(units.map((unit) => unit.taskId));

    return tasks.filter(
      (task) =>
        withUnits.has(task.id) &&
        task.archivedAt === null &&
        !task.routine.archived &&
        task.frequency.kind !== RoutineFrequencyKind.ONCE,
    );
  }
}

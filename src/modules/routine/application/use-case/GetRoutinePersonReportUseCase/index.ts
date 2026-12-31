import { Inject, NotFoundException } from '@nestjs/common';

import {
  GetRoutinePersonReportInput,
  GetRoutinePersonReportSchema,
} from '@routine/application/dto/Report';
import { loadReport } from '@routine/application/service/ReportLoad';
import { formerKeyOf, resolveScope } from '@routine/application/service/ReportScope';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { ReportPersonKind } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { PersonCard, summarizePeople } from '@routine/domain/service/PersonSummary';
import { reportPeriod, ReportPeriod } from '@routine/domain/service/ReportPeriod';
import {
  PersonItem,
  PersonItemCounts,
  PersonItemRef,
  personItems,
} from '@routine/domain/service/ReportPersonItems';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface PersonReportData {
  counts: PersonItemCounts;
  items: PersonItem[];
  period: ReportPeriod;
  person: { fairShare: null | number; name: null | string } & PersonCard;
  // The names of the ids that appear in `doneById` and `ownerUserId` (a former member never does: those ids are null).
  people: Map<
    string,
    { kind: ReportPersonKind.MEMBER | ReportPersonKind.VIEWER; name: null | string }
  >;
  today: string;
  truncated: boolean;
}

// Spec 183 FR 15-19: what one person did, skipped and missed in the period (and what others did on their turns). The numbers of
// the `person` block are those of the report card of the same person: same units, same pure rules.
export class GetRoutinePersonReportUseCase implements UseCaseWithParams<
  GetRoutinePersonReportInput,
  PersonReportData
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: GetRoutinePersonReportInput): Promise<PersonReportData> {
    const input = validate(GetRoutinePersonReportSchema, params);
    const { clock, userId } = input;

    return withRoutineErrors(async () => {
      const period = reportPeriod({ kind: input.kind, start: input.start, today: clock.today });
      const scope = resolveScope({
        accessibleOwners: input.accessibleOwners,
        ownerId: input.ownerId,
        userId,
      });
      const loaded = await loadReport<RoutineTaskMarkEntity>({
        clock,
        marks: this.marks,
        owners: scope.owners,
        period,
        readMarks: async (range) =>
          this.marks.findMarks({
            floatingTaskIds: range.floatingTaskIds,
            from: range.from,
            onceTaskIds: [],
            taskIds: range.taskIds,
            to: range.to,
          }),
        swaps: this.swaps,
        timeZone: input.timeZone,
        withPrevious: false,
      });
      const memberIds = [
        ...new Set(
          scope.familyIds.flatMap((familyId) => input.memberIdsByFamily.get(familyId) ?? []),
        ),
      ];
      const { fairShare, people } = summarizePeople({
        entries: loaded.entries,
        familyInScope: scope.familyIds.length > 0,
        formerKeyOf,
        memberIds,
        names: input.names,
        units: loaded.units,
        unownedTasks: loaded.unownedTasks,
        viewerId: userId,
      });
      const card = people.find(
        (candidate) =>
          (candidate.userId !== null && candidate.userId === input.userKey) ||
          (candidate.formerKey !== undefined && candidate.formerKey === input.userKey),
      );

      if (!card) {
        throw new NotFoundException();
      }

      const known = new Set([userId, ...memberIds]);
      const refs = new Map<string, PersonItemRef>(
        loaded.tasks.map((task) => [
          task.id,
          {
            name: task.name,
            routineColor: task.routine.color,
            routineIcon: task.routine.icon,
            routineId: task.routine.id,
            routineName: task.routine.name,
          },
        ]),
      );
      const result = personItems({
        entries: loaded.entries,
        filter: input.filter,
        formerKeyOf,
        marks: loaded.marks,
        person: { formerKey: card.formerKey, userId: card.userId },
        taskRefs: refs,
        units: loaded.units,
      });
      // A former member has no id in the payload: their ids become null.
      function visible(id: null | string): null | string {
        return id !== null && known.has(id) ? id : null;
      }
      const named = new Map(
        [...known].map((id) => [
          id,
          {
            kind:
              id === userId
                ? (ReportPersonKind.VIEWER as const)
                : (ReportPersonKind.MEMBER as const),
            name: input.names.get(id) ?? null,
          },
        ]),
      );

      return {
        counts: result.counts,
        items: result.items.map((item) => ({
          ...item,
          doneById: visible(item.doneById),
          ownerUserId: visible(item.ownerUserId),
        })),
        people: named,
        period,
        person: {
          ...card,
          fairShare,
          name: card.userId === null ? null : (input.names.get(card.userId) ?? null),
        },
        today: clock.today,
        truncated: result.truncated,
      };
    });
  }
}

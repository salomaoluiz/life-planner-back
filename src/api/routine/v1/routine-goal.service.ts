import { Injectable } from '@nestjs/common';

import {
  GoalDayViewApiType,
  GoalEntryCreatedApiType,
  GoalEntryDeletedApiType,
  GoalLastDeletedApiType,
} from '@api/routine/v1/dto/routine-goal.dto';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { toGoalDayOutput, toGoalEntryOutput } from '@api/routine/v1/routine-goal-output';
import { MarkContext, RoutineService } from '@api/routine/v1/routine.service';
import { AddGoalEntryUseCase } from '@routine/application/use-case/AddGoalEntryUseCase';
import { DeleteGoalEntryUseCase } from '@routine/application/use-case/DeleteGoalEntryUseCase';
import { GetGoalDayUseCase } from '@routine/application/use-case/GetGoalDayUseCase';
import { RoutineGoalDay } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { GoalDayState } from '@routine/domain/service/GoalDayState';
import { Database } from '@shared/infra/db/Database';

// Spec 191: the entries of a goal day. The API resolves who the caller is and their clock, runs the entry use case and, when the
// day crosses the goal, the mark path of `RoutineService` (stock 186, expense 188) in ONE transaction. No route here records history
// (FR 24): an entry and the auto mark it causes are frequent, personal and low value.
@Injectable()
export class RoutineGoalService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly db: Database,
    private readonly routines: RoutineService,
    private readonly addGoalEntryUseCase: AddGoalEntryUseCase,
    private readonly deleteGoalEntryUseCase: DeleteGoalEntryUseCase,
    private readonly getGoalDayUseCase: GetGoalDayUseCase,
  ) {}

  // 201 with the new entry, 200 when the `clientId` was already logged (the stored entry and the current day).
  async addEntry(
    userId: string,
    taskId: string,
    dueDate: string,
    body: { amount: number; clientId?: string },
  ): Promise<{ body: GoalEntryCreatedApiType; status: 200 | 201 }> {
    const context = await this.markContext(userId);

    return this.db.runInTransaction(async () => {
      const added = await this.addGoalEntryUseCase.execute({
        accessibleOwners: context.accessibleOwners,
        amount: body.amount,
        clientId: body.clientId,
        clock: context.clock,
        dueDate,
        taskId,
        userId,
      });
      const mark =
        added.transition === 'MARK_DONE'
          ? await this.routines.applyMarkIn(context, taskId, dueDate, {
              source: 'GOAL',
              status: 'DONE',
            })
          : undefined;

      return {
        body: {
          ...(mark && mark.consumption.length > 0 ? { consumption: mark.consumption } : {}),
          day: this.dayOutput(
            added.day,
            mark ? { status: RoutineMarkStatus.DONE } : added.mark,
            context.clock.today,
          ),
          entry: toGoalEntryOutput(added.entry),
          ...(mark ? { mark } : {}),
        },
        status: added.replayed ? 200 : 201,
      };
    });
  }

  async day(userId: string, taskId: string, dueDate: string): Promise<GoalDayViewApiType> {
    const context = await this.markContext(userId);
    const view = await this.getGoalDayUseCase.execute({
      accessibleOwners: context.accessibleOwners,
      clock: context.clock,
      dueDate,
      taskId,
    });

    return {
      allowedDates: view.allowedDates,
      day: toGoalDayOutput({ canLog: view.canLog, day: view.day, state: view.state }),
      entries: view.entries.map(toGoalEntryOutput),
    };
  }

  async deleteEntry(userId: string, entryId: string): Promise<GoalEntryDeletedApiType> {
    const context = await this.markContext(userId);

    return this.db.runInTransaction(async () => {
      const removed = await this.deleteGoalEntryUseCase.execute({
        accessibleOwners: context.accessibleOwners,
        clock: context.clock,
        entryId,
        userId,
      });
      const undone = await this.undoIfNeeded(context, removed);

      return {
        day: this.dayOutput(removed.day, undone ? null : removed.mark, context.clock.today),
        ...(undone ? { undoneMark: true as const } : {}),
      };
    });
  }

  async deleteLast(
    userId: string,
    taskId: string,
    dueDate: string,
  ): Promise<GoalLastDeletedApiType> {
    const context = await this.markContext(userId);

    return this.db.runInTransaction(async () => {
      const removed = await this.deleteGoalEntryUseCase.execute({
        accessibleOwners: context.accessibleOwners,
        clock: context.clock,
        dueDate,
        last: true,
        taskId,
        userId,
      });
      const undone = await this.undoIfNeeded(context, removed);

      return {
        day: this.dayOutput(removed.day, undone ? null : removed.mark, context.clock.today),
        removedEntryId: removed.removedEntryId,
        ...(undone ? { undoneMark: true as const } : {}),
      };
    });
  }

  // The entry was just accepted: the day can take more entries (a skipped day was refused before).
  private dayOutput(
    day: RoutineGoalDay,
    mark: null | Pick<RoutineTaskMarkEntity, 'status'>,
    today: string,
  ) {
    return toGoalDayOutput({
      canLog: true,
      day,
      state: GoalDayState.goalDayState({
        dueDate: day.dueDate,
        goal: day.goalCents,
        mark,
        today,
        total: day.totalCents,
      }),
    });
  }

  private async markContext(userId: string): Promise<MarkContext> {
    const { accessibleOwners } = await this.context.access(userId);
    const { minutes, today } = await this.context.clock(userId);

    return { accessibleOwners, clock: { minutes, today }, userId };
  }

  private async undoIfNeeded(
    context: MarkContext,
    removed: { dueDate: string; task: { id: string }; transition: string },
  ): Promise<boolean> {
    if (removed.transition !== 'UNDO_DONE') {
      return false;
    }

    await this.routines.undoMarkIn(context, removed.task.id, removed.dueDate, 'GOAL');

    return true;
  }
}

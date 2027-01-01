import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { z } from 'zod';

import {
  ExpensePlanApiType,
  ExpensePlanBodyApiSchema,
  ExpensePlanSummaryApiType,
} from '@api/routine/v1/dto/routine.dto';
import { ConfirmManagedOccurrenceUseCase } from '@finance/application/use-case/ConfirmManagedOccurrenceUseCase';
import { DeleteManagedOccurrenceRowUseCase } from '@finance/application/use-case/DeleteManagedOccurrenceRowUseCase';
import { EndManagedRecurrencesUseCase } from '@finance/application/use-case/EndManagedRecurrencesUseCase';
import { FindManagedRecurrencesByTasksUseCase } from '@finance/application/use-case/FindManagedRecurrencesByTasksUseCase';
import { SaveManagedRecurrenceUseCase } from '@finance/application/use-case/SaveManagedRecurrenceUseCase';
import { SyncManagedRecurrenceUseCase } from '@finance/application/use-case/SyncManagedRecurrenceUseCase';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import { RecurrenceStatus } from '@finance/domain/enum';
import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { GetTaskExpenseContextUseCase } from '@routine/application/use-case/GetTaskExpenseContextUseCase';
import { SetTaskMarkExpenseRowUseCase } from '@routine/application/use-case/SetTaskMarkExpenseRowUseCase';
import { PreviousMark } from '@routine/application/use-case/SetTaskMarkUseCase';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { planEligibility, seriesRule } from '@routine/domain/service/ExpensePlanRules';

export interface CreatedExpense {
  currency: string;
  date: string;
  rowId: string;
  value: number;
}
export type ExpenseEndReason =
  | 'OWNER_MOVED'
  | 'PLAN_REMOVED'
  | 'ROUTINE_ARCHIVED'
  | 'SOURCE_ARCHIVED'
  | 'TASK_ARCHIVED';
export type ExpensePlanBody = z.infer<typeof ExpensePlanBodyApiSchema>;

interface Clock {
  minutes: number;
  today: string;
}

export function toPlanOutput(series: RecurrenceEntity): ExpensePlanApiType {
  const active = series.status === RecurrenceStatus.ACTIVE;

  return {
    accountId: series.accountId,
    categoryId: series.categoryId,
    creditCardId: series.creditCardId,
    currency: series.currency,
    description: series.description,
    ...(active ? {} : { endedReason: series.routineEndedReason ?? 'PLAN_REMOVED' }),
    nextDate: active ? series.nextOccurrenceDate : null,
    notes: series.notes,
    recurrenceId: series.id,
    status: active ? 'ACTIVE' : 'ENDED',
    tagIds: series.tags.map((tag) => tag.id),
    value: series.value,
  };
}
export function toPlanSummary(plan: ExpensePlanApiType): ExpensePlanSummaryApiType {
  return { currency: plan.currency, status: plan.status, value: plan.value };
}

function plan422(code: string, message: string, extra: Record<string, unknown> = {}) {
  return new UnprocessableEntityException({ code, message, statusCode: 422, ...extra });
}

// Spec 188 FR 5: the only seam between the routine writes and the finance series a task drives (the two modules never import each
// other). Every method runs in the transaction the caller opened; the rules live in the finance and routine use cases.
@Injectable()
export class RoutineTaskExpenseService {
  constructor(
    private readonly confirmManagedOccurrenceUseCase: ConfirmManagedOccurrenceUseCase,
    private readonly deleteManagedOccurrenceRowUseCase: DeleteManagedOccurrenceRowUseCase,
    private readonly endManagedRecurrencesUseCase: EndManagedRecurrencesUseCase,
    private readonly findManagedRecurrencesByTasksUseCase: FindManagedRecurrencesByTasksUseCase,
    private readonly getTaskExpenseContextUseCase: GetTaskExpenseContextUseCase,
    private readonly saveManagedRecurrenceUseCase: SaveManagedRecurrenceUseCase,
    private readonly setTaskMarkExpenseRowUseCase: SetTaskMarkExpenseRowUseCase,
    private readonly syncManagedRecurrenceUseCase: SyncManagedRecurrenceUseCase,
  ) {}

  // FR 1-4: sets (or updates in place) the plan of a task. Never creates a real row.
  async applyPlan(args: {
    accessibleOwners: OwnerAccess[];
    clock: Clock;
    plan: ExpensePlanBody;
    taskId: string;
  }): Promise<void> {
    const { accessibleOwners, clock, plan, taskId } = args;
    const context = await this.getTaskExpenseContextUseCase.execute({
      accessibleOwners,
      clock,
      taskId,
    });
    const { routine, task } = context;

    if (routine.archivedAt !== null || task.archivedAt !== null) {
      throw plan422('EXPENSE_PLAN_NOT_ALLOWED', 'The routine or the task is archived', {
        reason: 'ROUTINE_ARCHIVED',
      });
    }

    const eligibility = planEligibility(task.frequency);

    if (!eligibility.ok) {
      throw plan422('EXPENSE_PLAN_NOT_ALLOWED', 'This schedule cannot carry an expense plan', {
        reason: eligibility.reason,
      });
    }

    await this.saveManagedRecurrenceUseCase.execute({
      accessibleOwners,
      owner: routine.owner,
      ownerId: routine.ownerId,
      routineId: routine.id,
      rule: seriesRule(task.frequency) as NonNullable<ReturnType<typeof seriesRule>>,
      schedule: {
        mode: context.mode,
        openDate: context.openDate,
        taskEndDate: task.endDate,
        taskStartDate: context.anchorDate,
      },
      taskId,
      template: {
        accountId: plan.accountId,
        categoryId: plan.categoryId,
        creditCardId: plan.creditCardId,
        description: plan.description ?? task.name,
        notes: plan.notes ?? null,
        tagIds: plan.tagIds,
        value: plan.value,
      },
    });
  }

  // FR 4, 8, 11: after a task write the series follows the task (frequency, mode, start, end, name). A task that is no longer
  // eligible while a plan exists is refused (`EXPENSE_PLAN_REMOVE_FIRST`); the caller ends the plan first when the request removes it.
  async endForRoutine(
    routineId: string,
    reason: ExpenseEndReason,
    release = false,
  ): Promise<number> {
    return (
      await this.endManagedRecurrencesUseCase.execute({
        reason,
        release,
        routineIds: [routineId],
      })
    ).ended;
  }

  async endForTask(taskIds: string[], reason: ExpenseEndReason, release = false): Promise<number> {
    return (await this.endManagedRecurrencesUseCase.execute({ reason, release, taskIds })).ended;
  }

  async syncAfterTaskWrite(args: {
    accessibleOwners: OwnerAccess[];
    clock: Clock;
    openDate?: null | string;
    // false (marks and undo): a task that lost its eligibility never makes a mark fail, the series just stays where it is.
    strict?: boolean;
    taskId: string;
  }): Promise<void> {
    const { accessibleOwners, clock, taskId } = args;

    if (!(await this.activePlan(taskId))) {
      return;
    }

    const context = await this.getTaskExpenseContextUseCase.execute({
      accessibleOwners,
      clock,
      taskId,
    });
    const rule = seriesRule(context.task.frequency);

    if (!planEligibility(context.task.frequency).ok || rule === null) {
      if (args.strict === false) {
        return;
      }

      throw plan422('EXPENSE_PLAN_REMOVE_FIRST', 'Remove the expense plan first');
    }

    await this.syncManagedRecurrenceUseCase.execute({
      rule,
      schedule: {
        mode: context.mode,
        openDate: args.openDate === undefined ? context.openDate : args.openDate,
        taskEndDate: context.task.endDate,
        taskStartDate: context.anchorDate,
      },
      taskId,
    });
  }

  // FR 8: before the mark, under the task lock: is there an ACTIVE plan and which date is open. Nothing else is read without a plan.
  async beforeMark(args: {
    accessibleOwners: OwnerAccess[];
    clock: Clock;
    taskId: string;
  }): Promise<{ active: boolean; openDate: null | string }> {
    if (!(await this.activePlan(args.taskId))) {
      return { active: false, openDate: null };
    }

    const context = await this.getTaskExpenseContextUseCase.execute(args);

    return { active: true, openDate: context.openDate };
  }

  // FR 8-10: what a mark write means for the series. Order: give back the row of the mark it replaced when its meaning changed
  // (a paid row answers 409 and the whole transaction rolls back), confirm the open occurrence on a DONE of the open date, then
  // re-sync the position from the task (pure function of the task and its marks).
  async applyMark(args: {
    accessibleOwners: OwnerAccess[];
    active: boolean;
    clock: Clock;
    dueDate: string;
    mark: null | Pick<RoutineTaskMarkEntity, 'doneOn' | 'status'>;
    openDate: null | string;
    previous: null | PreviousMark;
    taskId: string;
  }): Promise<{ expense?: CreatedExpense }> {
    const { accessibleOwners, active, clock, dueDate, mark, previous, taskId } = args;
    const done = mark?.status === RoutineMarkStatus.DONE;
    const sameDone =
      previous?.status === RoutineMarkStatus.DONE && done && previous.doneOn === mark.doneOn;
    const reopens = previous?.expenseRowId != null && !sameDone;

    if (previous?.expenseRowId != null && reopens) {
      await this.revertRow(accessibleOwners, previous.expenseRowId, clock.today);
      await this.setTaskMarkExpenseRowUseCase.execute({
        accessibleOwners,
        dueDate,
        expenseRowId: null,
        taskId,
      });
    }

    if (!active) {
      return {};
    }

    let expense: CreatedExpense | undefined;

    if (done && !sameDone && (reopens || dueDate === args.openDate)) {
      // The occurrence a DONE closes is still the open one (it was, or the row we just gave back reopened it).
      if (reopens) {
        await this.syncAfterTaskWrite({
          accessibleOwners,
          clock,
          openDate: dueDate,
          strict: false,
          taskId,
        });
      }

      const confirmed = await this.confirmManagedOccurrenceUseCase.execute({
        accessibleOwners,
        doneOn: mark.doneOn,
        taskId,
        today: clock.today,
      });

      if (confirmed && !confirmed.reused) {
        await this.setTaskMarkExpenseRowUseCase.execute({
          accessibleOwners,
          dueDate,
          expenseRowId: confirmed.rowId,
          taskId,
        });
        expense = {
          currency: confirmed.currency,
          date: confirmed.date,
          rowId: confirmed.rowId,
          value: confirmed.value,
        };
      }
    }

    await this.syncAfterTaskWrite({ accessibleOwners, clock, strict: false, taskId });

    return expense ? { expense } : {};
  }

  // FR 10: undoing a mark deletes the row it created (409 when paid) and the series goes back.
  async applyUndo(args: {
    accessibleOwners: OwnerAccess[];
    clock: Clock;
    expenseRowId: null | string;
    taskId: string;
  }): Promise<void> {
    const { accessibleOwners, clock, expenseRowId, taskId } = args;

    if (expenseRowId !== null) {
      await this.revertRow(accessibleOwners, expenseRowId, clock.today);
    }

    await this.syncAfterTaskWrite({ accessibleOwners, clock, strict: false, taskId });
  }

  // A request that only carries `expensePlan`: the task it changes (read and checked under the task lock). An archived family or
  // routine refuses every plan write.
  async writableTask(args: {
    accessibleOwners: OwnerAccess[];
    clock: Clock;
    taskId: string;
  }): Promise<RoutineTaskEntity> {
    const { routine, task } = await this.getTaskExpenseContextUseCase.execute(args);

    ensureOwnerWritable(args.accessibleOwners, routine);

    if (routine.archivedAt !== null) {
      throw plan422('EXPENSE_PLAN_NOT_ALLOWED', 'The routine is archived', {
        reason: 'ROUTINE_ARCHIVED',
      });
    }

    return task;
  }

  // FR 13, section 7: ONE indexed read of the plans of the tasks on screen; none without tasks.
  private async activePlan(taskId: string): Promise<boolean> {
    const plans = await this.findManagedRecurrencesByTasksUseCase.execute({ taskIds: [taskId] });

    return plans.get(taskId)?.status === RecurrenceStatus.ACTIVE;
  }

  async plansForTasks(taskIds: string[]): Promise<Map<string, ExpensePlanApiType>> {
    if (taskIds.length === 0) {
      return new Map();
    }

    const series = await this.findManagedRecurrencesByTasksUseCase.execute({ taskIds });

    return new Map([...series].map(([taskId, item]) => [taskId, toPlanOutput(item)]));
  }

  private async revertRow(
    accessibleOwners: OwnerAccess[],
    rowId: string,
    today: string,
  ): Promise<void> {
    await this.deleteManagedOccurrenceRowUseCase.execute({ accessibleOwners, rowId, today });
  }
}

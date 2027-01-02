import { Inject, NotFoundException } from '@nestjs/common';

import { SetMarkInput, SetMarkSchema } from '@routine/application/dto/Mark';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { DayTask } from '@routine/domain/entity/DayTask';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
  RoutineStockMode,
} from '@routine/domain/enum';
import {
  GoalReached,
  IRoutineMarkRepository,
  MarkTx,
  RoutineMarkWrite,
} from '@routine/domain/repository';
import { CommentRules } from '@routine/domain/service/CommentRules';
import { CommentText } from '@routine/domain/service/CommentText';
import { OccurrenceData, ownerFields } from '@routine/domain/service/DayOccurrences';
import { anchorOf } from '@routine/domain/service/FloatingSchedule';
import { weekBounds } from '@routine/domain/service/LocalDay';
import {
  MarkConsumptionResult,
  plan as planConsumption,
} from '@routine/domain/service/MarkConsumptionPlan';
import {
  assertDate,
  assertDoneBy,
  assertDoneOn,
  assertFloatingDate,
  markId,
  normalizeNote,
  normalizeSkip,
} from '@routine/domain/service/MarkRules';
import { isOpenOlderAllowed } from '@routine/domain/service/MarkScope';
import { hasOwner, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { forWeight } from '@routine/domain/service/RoutinePoints';
import { crossed, monthOf } from '@routine/domain/service/RoutinePointsGoal';
import { isDueOn, openDateOf, weekTarget } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { uuidV4 } from '@shared/infra/uuid';
import { validate } from '@shared/infra/validation';

// Spec 174 FR 2-4, 10-12, 15-16: an idempotent upsert of the mark of one occurrence. The task row is locked first, so
// two members ticking the same TIMES_PER_WEEK task cannot both pass the target.
// Spec 185: `nextDueDate` is the open date after the write, only for a task counting from the last time done.
// Spec 186: `stock` is what the API layer does to the stock after this write (plain data: this use case never calls stock). `consumes`
// are taken out under `gestureId`, `revertGestureId` is given back, `links` are the task links the answer reports on.
// Spec 188: `previousMark` is the mark the write replaced (its status, done day and the finance row it created): the API layer
// reverts that row when the write changes what the mark means (DONE -> SKIPPED, another done day). Null on a first write.
export type MarkedOccurrence = {
  // Spec 190 FR 10: the comment written in the same transaction as the mark.
  comment?: RoutineOccurrenceCommentEntity;
  goalReached?: GoalReached;
  nextDueDate?: null | string;
  previousMark: null | PreviousMark;
  stock: MarkStockOutcome;
} & OccurrenceData;
export interface MarkStockOutcome extends Omit<MarkConsumptionResult, 'gestureId'> {
  // The gesture stored on the mark by this write; null when it did not store a new one.
  gestureId: null | string;
  links: RoutineTaskStockLink[];
  mode: RoutineStockMode;
}
export interface PreviousMark {
  doneOn: string;
  expenseRowId: null | string;
  status: RoutineMarkStatus;
}

export class SetTaskMarkUseCase implements UseCaseWithParams<SetMarkInput, MarkedOccurrence> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: SetMarkInput): Promise<MarkedOccurrence> {
    const input = validate(SetMarkSchema, params);

    return withRoutineErrors(async () => {
      const found = await this.marks.findTaskForMark(input.taskId);

      if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
        throw new NotFoundException();
      }

      const { routine, task } = found;

      assertRoutineWritable(routine, input.accessibleOwners);

      if (task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.TASK_ARCHIVED, 'The task is archived');
      }

      // Spec 191 FR 13: a DONE on a goal task comes only from its entries (the goal use cases pass `source: 'GOAL'`).
      if (
        task.goal !== null &&
        input.status === RoutineMarkStatus.DONE &&
        input.source !== 'GOAL'
      ) {
        throw routineRefusal(
          RoutineErrorCode.GOAL_TASK_USE_ENTRIES,
          'Log the quantity to finish a goal task',
        );
      }

      const floating = task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;

      assertDate({
        clock: input.clock,
        dueDate: input.dueDate,
        endDate: task.endDate,
        frequencyKind: task.frequency.kind,
        // A task counting from the last time done checks its date inside the lock (it needs the latest mark).
        isDue: floating || isDueOn(task, input.dueDate),
        openOlderAllowed: isOpenOlderAllowed(task),
        startDate: task.startDate,
      });

      if (!floating && input.status === RoutineMarkStatus.DONE && input.doneOn !== undefined) {
        throw routineRefusal(
          RoutineErrorCode.DONE_ON_INVALID,
          'Only a task counting from the last time done takes a done day',
        );
      }

      const done = input.status === RoutineMarkStatus.DONE;
      const explicitDoneBy = input.status === RoutineMarkStatus.DONE ? input.doneById : undefined;
      const doneById = done ? (explicitDoneBy ?? input.userId) : null;

      if (doneById !== null) {
        assertDoneBy({
          doneById,
          memberIds:
            routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : null,
          ownerType: routine.owner,
          ownerUserId: routine.ownerId,
        });
      }

      // Spec 190 FR 10: the text and the mentions are checked BEFORE anything is written; a refusal leaves no mark. The date is
      // commentable by construction (it has the mark being written); the 200 limit is checked inside the lock.
      const commentWrite = await this.commentOf(input, routine);
      const skip =
        input.status === RoutineMarkStatus.SKIPPED
          ? normalizeSkip(input.skipReasonKey, input.skipReason)
          : { key: null, text: null };
      const note = input.note === undefined ? undefined : normalizeNote(input.note, input.status);
      const write: RoutineMarkWrite = {
        doneById,
        doneOn: input.clock.today,
        dueDate: input.dueDate,
        id: markId(task.id, input.dueDate),
        markedAt: new Date(),
        markedById: input.userId,
        note: note ?? null,
        skipReason: skip.text,
        skipReasonKey: skip.key,
        status: input.status as RoutineMarkStatus,
        taskId: task.id,
        turnUserId: null,
        // Spec 176: every upsert of a family task stores the current task weight (personal tasks: null).
        weight: routine.owner === OwnerType.FAMILY ? task.weight : null,
      };
      const target = weekTarget(task);
      const week = weekBounds(input.dueDate);
      const result = await this.marks.withTaskLock(task.id, async (tx) => {
        // Every other DONE of the week; replacing the mark of this very date never counts twice.
        const others =
          target !== null && task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK
            ? await tx.countDoneInRange(task.id, week.from, week.to, input.dueDate)
            : 0;

        if (target !== null && done && others >= target) {
          throw routineRefusal(RoutineErrorCode.WEEK_TARGET_REACHED, 'The weekly target is met');
        }

        // Spec 175 FR 12 and spec 177 FR 5: a rotation task, or any occurrence with an override, stores its owner (spec 178: also a single assignee); a replace
        // keeps the one stored at the first write.
        const existing = (await tx.find(task.id, input.dueDate)) ?? null;
        const override = await tx.findOverride(task.id, input.dueDate);
        const rotation =
          task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
        const overrides = new Map<string, RoutineTurnOverride>(
          override ? [[ownerKey(task.id, input.dueDate), override]] : [],
        );
        // Spec 185: a task counting from the last time done reads its latest mark under the lock; the open date comes from it.
        const latest = floating ? ((await tx.latest(task.id)) ?? null) : null;
        const scheduled = floating ? attachFloating([task], latest ? [latest] : [])[0] : task;
        const sameDone = existing !== null && existing.status === RoutineMarkStatus.DONE && done;
        const doneOn = floating
          ? await this.floatingDoneOn({ existing: sameDone ? existing : null, input, task, tx })
          : input.clock.today;

        if (floating) {
          assertFloatingDate({
            changesMark:
              existing !== null &&
              (existing.status !== input.status || (done && doneOn !== existing.doneOn)),
            dueDate: input.dueDate,
            existing: existing !== null,
            latestDate: latest?.dueDate ?? null,
            openDate: openDateOf(scheduled),
          });
        }

        // Spec 178 FR 5: every family task that has an owner (rotation, override or single assignee) stores it.
        const turnUserId =
          existing?.turnUserId ??
          (routine.owner === OwnerType.FAMILY && (hasOwner(task, rotation) || override !== null)
            ? ownerOn(scheduled, rotation, overrides, input.dueDate)
            : null);
        // Spec 185: a re-PUT of the same DONE keeps its note unless the body sends one; a re-PUT with no new done day or marker
        // (a note edit) keeps who and when.
        const keptNote = done ? (existing?.note ?? null) : null;
        // Spec 186: only the transition into DONE consumes, DONE -> SKIPPED reverts the stored gesture; the body is validated always.
        const consumption = planConsumption({
          after: input.status as RoutineMarkStatus,
          before: existing?.status ?? null,
          consumption: input.status === RoutineMarkStatus.DONE ? input.consumption : undefined,
          existingGestureId: existing?.stockGestureId ?? null,
          links: task.stockLinks,
          newGestureId: uuidV4,
          stockMode: task.stockMode,
        });
        const kept = floating && sameDone && input.doneOn === undefined ? existing : null;
        // Spec 189 FR 5: only a DONE of a family task earns points, and only while the family's points are on at write time. A DONE
        // written again keeps what the mark already earned (a note edit or another doer: the points follow `done_by_id`, they are
        // never recomputed, so a weight change later and a switch turned on later change nothing).
        const settings =
          done && routine.owner === OwnerType.FAMILY
            ? await tx.findPointsSettings(routine.ownerId)
            : null;
        let points: null | number = null;

        if (done && sameDone) {
          points = existing.points;
        } else if (done && settings?.enabled) {
          points = forWeight(write.weight, task.weight);
        }

        const mark = await tx.upsert({
          ...write,
          doneById: kept && explicitDoneBy === undefined ? kept.doneById : write.doneById,
          doneOn,
          note: note === undefined ? keptNote : note,
          points,
          stockGestureId: consumption.gestureId,
          turnUserId,
        });

        // Spec 177 FR 10: marking (or skipping) closes the OPEN requests that hold this occurrence.
        await tx.expireOpenRequests(task.id, input.dueDate);

        const comment = commentWrite
          ? await tx.createComment({ ...commentWrite, dueDate: input.dueDate, taskId: task.id })
          : undefined;

        // Spec 189 FR 19: the write that crosses the goal stores the month reached (once, a conditional UPDATE) and reports it.
        const goalReached = await this.goalCrossed({
          doneOn: mark.doneOn,
          dueDate: input.dueDate,
          familyId: routine.ownerId,
          points,
          settings,
          taskId: task.id,
          tx,
        });
        // The latest mark after the write: the new one unless it is older than the latest (a note edit).
        const after = latest !== null && latest.dueDate > mark.dueDate ? latest : mark;

        return {
          comment,
          consumption,
          goalReached,
          mark,
          others,
          overrides,
          previousMark: existing
            ? {
                doneOn: existing.doneOn,
                expenseRowId: existing.expenseRowId,
                status: existing.status,
              }
            : null,
          scheduledAfter: floating ? attachFloating([task], [after])[0] : null,
        };
      });
      const dayTask: DayTask = {
        ...task,
        // Spec 185: the write paths build the day task without a room (the reads carry it).
        room: null,
        routine: {
          archived: routine.archivedAt !== null,
          color: routine.color,
          icon: routine.icon,
          id: routine.id,
          name: routine.name,
          ownerId: routine.ownerId,
          ownerType: routine.owner,
        },
      };

      return {
        canRequest: false,
        ...(result.comment ? { comment: result.comment } : {}),
        dueDate: input.dueDate,
        ...(result.goalReached ? { goalReached: result.goalReached } : {}),
        mark: result.mark,
        missedOn: null,
        previousMark: result.previousMark,
        request: null,
        state: occurrenceState({
          clock: input.clock,
          dueDate: input.dueDate,
          mark: result.mark,
          task,
        }),
        task: dayTask,
        ...ownerFields(task, input.dueDate, result.mark, result.overrides),
        ...(result.scheduledAfter ? { nextDueDate: openDateOf(result.scheduledAfter) } : {}),
        stock: {
          consumes: result.consumption.consumes,
          gestureId: result.consumption.gestureId ?? null,
          links: task.stockLinks,
          mode: task.stockMode,
          revertGestureId: result.consumption.revertGestureId,
          skipped: result.consumption.skipped,
        },
        week: target === null ? null : { done: result.others + (done ? 1 : 0), target },
      };
    });
  }

  // Spec 190 FR 10: the validated comment of the write (author = the caller), or undefined when the body sends none.
  private async commentOf(
    input: {
      comment?: { body: string };
      loadMemberIds: (familyId: string) => Promise<string[]>;
      loadNames?: (ids: string[]) => Promise<Record<string, null | string>>;
      userId: string;
    },
    routine: { owner: OwnerType; ownerId: string },
  ): Promise<{ authorId: string; body: string; mentions: string[] } | undefined> {
    if (input.comment === undefined) {
      return undefined;
    }

    const tokens = CommentText.parse(input.comment.body).mentions;
    const names = tokens.length > 0 && input.loadNames ? await input.loadNames(tokens) : {};
    const text = CommentText.validate(input.comment.body, names);

    if (!text.ok) {
      throw routineRefusal(RoutineErrorCode.COMMENT_INVALID, 'The comment text is not valid', {
        reason: text.reason,
      });
    }

    const mentions = CommentText.parse(text.text).mentions;

    return {
      authorId: input.userId,
      body: text.text,
      mentions: CommentRules.assertMentions({
        acceptedMemberIds: new Set(
          routine.owner === OwnerType.FAMILY && mentions.length > 0
            ? await input.loadMemberIds(routine.ownerId)
            : [],
        ),
        authorId: input.userId,
        mentions,
        ownerType: routine.owner,
      }),
    };
  }

  // Spec 189 FR 19: the month total before this mark's points and after; crossing the goal (once per month) is reported.
  private async goalCrossed(args: {
    doneOn: string;
    dueDate: string;
    familyId: string;
    points: null | number;
    settings: {
      enabled: boolean;
      goalPoints: null | number;
      goalReachedMonth: null | string;
      goalReward: null | string;
    } | null;
    taskId: string;
    tx: MarkTx;
  }): Promise<GoalReached | undefined> {
    const { points, settings, tx } = args;

    if (
      points === null ||
      !settings?.enabled ||
      settings.goalPoints === null ||
      settings.goalReward === null
    ) {
      return undefined;
    }

    const month = monthOf(args.doneOn);
    const before = await tx.sumFamilyPointsInMonth(args.familyId, month, {
      dueDate: args.dueDate,
      taskId: args.taskId,
    });
    const earned = before + points;

    if (
      !crossed({
        after: earned,
        before,
        goalPoints: settings.goalPoints,
        month,
        reachedMonth: settings.goalReachedMonth,
      }) ||
      !(await tx.markGoalReached(args.familyId, month))
    ) {
      return undefined;
    }

    return {
      earned,
      familyId: args.familyId,
      goalPoints: settings.goalPoints,
      month,
      reward: settings.goalReward,
    };
  }

  // Spec 185 FR 11: the day a floating DONE counts from: the body's `doneOn` (checked against the mark before), the stored one on
  // an edit that sends none, else today.
  private async floatingDoneOn(args: {
    existing: null | RoutineTaskMarkEntity;
    input: SetMarkInput;
    task: RoutineTaskEntity;
    tx: MarkTx;
  }): Promise<string> {
    const { existing, input, task, tx } = args;

    if (input.status !== RoutineMarkStatus.DONE) {
      return input.clock.today;
    }

    if (input.doneOn === undefined) {
      return existing?.doneOn ?? input.clock.today;
    }

    const previous = await tx.previousTo(task.id, input.dueDate);

    assertDoneOn({
      doneOn: input.doneOn,
      previousAnchor: anchorOf(previous, task.lastDoneBefore),
      today: input.clock.today,
    });

    return input.doneOn;
  }
}

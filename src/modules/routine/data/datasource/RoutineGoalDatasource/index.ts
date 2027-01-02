import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { toDecimal } from '@routine/data/datasource/mapper/RoutineGoalMapper';
import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  GoalDayRow,
  GoalEntryRow,
  IRoutineGoalDatasource,
} from '@routine/data/repository/datasource/IRoutineGoalDatasource';
import { GoalEntryWrite } from '@routine/domain/repository';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class RoutineGoalDatasource implements IRoutineGoalDatasource {
  constructor(private readonly db: Database) {}

  async countGoalTasksByRoutine(routineId: string): Promise<number> {
    return this.db.client.routineTask.count({
      where: { goal_amount: { not: null }, routine_id: routineId },
    });
  }

  async deleteEntry(entryId: string): Promise<{ day: GoalDayRow; entry: GoalEntryRow } | null> {
    const entry = await this.db.client.routineTaskGoalEntry.findUnique({ where: { id: entryId } });

    return entry === null ? null : this.removeEntry(entry);
  }

  async deleteLastEntry(
    taskId: string,
    dueDate: string,
  ): Promise<{ day: GoalDayRow; entry: GoalEntryRow } | null> {
    const entry = await this.db.client.routineTaskGoalEntry.findFirst({
      orderBy: [{ logged_at: 'desc' }, { id: 'desc' }],
      where: { due_date: toDay(dueDate), task_id: taskId },
    });

    return entry === null ? null : this.removeEntry(entry);
  }

  async entriesOf(taskId: string, dueDate: string): Promise<GoalEntryRow[]> {
    return this.db.client.routineTaskGoalEntry.findMany({
      orderBy: [{ logged_at: 'asc' }, { id: 'asc' }],
      where: { due_date: toDay(dueDate), task_id: taskId },
    });
  }

  async findDay(taskId: string, dueDate: string): Promise<GoalDayRow | null> {
    return this.db.client.routineTaskGoalDay.findUnique({
      where: { task_id_due_date: { due_date: toDay(dueDate), task_id: taskId } },
    });
  }

  // ONE statement for every pair: the tasks and the date range narrow the scan, the repository keeps the pairs it asked for.
  async findDays(pairs: { dueDate: string; taskId: string }[]): Promise<GoalDayRow[]> {
    if (pairs.length === 0) {
      return [];
    }

    const dates = pairs.map((pair) => pair.dueDate).sort();

    return this.db.client.routineTaskGoalDay.findMany({
      where: {
        due_date: { gte: toDay(dates[0]), lte: toDay(dates[dates.length - 1]) },
        task_id: { in: Array.from(new Set(pairs.map((pair) => pair.taskId))) },
      },
    });
  }

  async findEntry(entryId: string): Promise<GoalEntryRow | null> {
    return this.db.client.routineTaskGoalEntry.findUnique({ where: { id: entryId } });
  }

  async findEntryByClientId(taskId: string, clientId: string): Promise<GoalEntryRow | null> {
    return this.db.client.routineTaskGoalEntry.findFirst({
      where: { client_id: clientId, task_id: taskId },
    });
  }

  async findSeries(taskId: string, from: string, to: string): Promise<GoalDayRow[]> {
    return this.db.client.routineTaskGoalDay.findMany({
      orderBy: { due_date: 'asc' },
      where: { due_date: { gte: toDay(from), lte: toDay(to) }, task_id: taskId },
    });
  }

  // The day row is created with the goal snapshot at its first entry; the next entries only bump total, count and last logged.
  async insertEntry(
    write: GoalEntryWrite,
    id: string,
  ): Promise<{ day: GoalDayRow; entry: GoalEntryRow }> {
    const dueDate = toDay(write.dueDate);
    const loggedAt = new Date();
    const amount = toDecimal(write.amountCents);
    const day = await this.db.client.routineTaskGoalDay.upsert({
      create: {
        due_date: dueDate,
        entry_count: 1,
        goal_amount: toDecimal(write.goal.amountCents),
        goal_unit: write.goal.unit,
        goal_unit_label: write.goal.unitLabel,
        last_logged_at: loggedAt,
        task_id: write.taskId,
        total: amount,
      },
      update: {
        entry_count: { increment: 1 },
        last_logged_at: loggedAt,
        total: { increment: amount },
      },
      where: { task_id_due_date: { due_date: dueDate, task_id: write.taskId } },
    });
    const entry = await this.db.client.routineTaskGoalEntry.create({
      data: {
        amount,
        client_id: write.clientId,
        due_date: dueDate,
        id,
        logged_at: loggedAt,
        logged_by_id: write.loggedById,
        task_id: write.taskId,
      },
    });

    return { day, entry };
  }

  private async removeEntry(
    entry: GoalEntryRow,
  ): Promise<{ day: GoalDayRow; entry: GoalEntryRow }> {
    await this.db.client.routineTaskGoalEntry.delete({ where: { id: entry.id } });

    const latest = await this.db.client.routineTaskGoalEntry.findFirst({
      orderBy: [{ logged_at: 'desc' }, { id: 'desc' }],
      select: { logged_at: true },
      where: { due_date: entry.due_date, task_id: entry.task_id },
    });
    const day = await this.db.client.routineTaskGoalDay.update({
      data: {
        entry_count: { decrement: 1 },
        last_logged_at: latest?.logged_at ?? null,
        total: { decrement: new Prisma.Decimal(entry.amount) },
      },
      where: { task_id_due_date: { due_date: entry.due_date, task_id: entry.task_id } },
    });

    return { day, entry };
  }

  async setDayGoal(taskId: string, dueDate: string, goalCents: number): Promise<GoalDayRow | null> {
    const updated = await this.db.client.routineTaskGoalDay.updateManyAndReturn({
      data: { goal_amount: toDecimal(goalCents) },
      where: { due_date: toDay(dueDate), task_id: taskId },
    });

    return updated[0] ?? null;
  }
}

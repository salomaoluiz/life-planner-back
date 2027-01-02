import { Inject, Injectable } from '@nestjs/common';

import { toGoalDay, toGoalEntry } from '@routine/data/datasource/mapper/RoutineGoalMapper';
import { IRoutineGoalDatasource } from '@routine/data/repository/datasource/IRoutineGoalDatasource';
import {
  goalDayKey,
  RoutineGoalDay,
  RoutineGoalEntry,
} from '@routine/domain/entity/RoutineGoalEntity';
import { GoalEntryWrite, IRoutineGoalRepository } from '@routine/domain/repository';
import { uuidV4 } from '@shared/infra/uuid';

@Injectable()
export class RoutineGoalRepository implements IRoutineGoalRepository {
  constructor(
    @Inject('IRoutineGoalDatasource') private readonly datasource: IRoutineGoalDatasource,
  ) {}

  async countGoalTasksByRoutine(routineId: string): Promise<number> {
    return this.datasource.countGoalTasksByRoutine(routineId);
  }

  async deleteEntry(
    entryId: string,
  ): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry } | null> {
    return this.mapped(await this.datasource.deleteEntry(entryId));
  }

  async deleteLastEntry(
    taskId: string,
    dueDate: string,
  ): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry } | null> {
    return this.mapped(await this.datasource.deleteLastEntry(taskId, dueDate));
  }

  async entriesOf(taskId: string, dueDate: string): Promise<RoutineGoalEntry[]> {
    return (await this.datasource.entriesOf(taskId, dueDate)).map(toGoalEntry);
  }

  async findDay(taskId: string, dueDate: string): Promise<null | RoutineGoalDay> {
    const row = await this.datasource.findDay(taskId, dueDate);

    return row ? toGoalDay(row) : null;
  }

  async findDays(
    pairs: { dueDate: string; taskId: string }[],
  ): Promise<Map<string, RoutineGoalDay>> {
    const wanted = new Set(pairs.map((pair) => goalDayKey(pair.taskId, pair.dueDate)));
    const result = new Map<string, RoutineGoalDay>();

    for (const row of await this.datasource.findDays(pairs)) {
      const day = toGoalDay(row);
      const key = goalDayKey(day.taskId, day.dueDate);

      if (wanted.has(key)) {
        result.set(key, day);
      }
    }

    return result;
  }

  async findEntry(entryId: string): Promise<null | RoutineGoalEntry> {
    const row = await this.datasource.findEntry(entryId);

    return row ? toGoalEntry(row) : null;
  }

  async findEntryByClientId(taskId: string, clientId: string): Promise<null | RoutineGoalEntry> {
    const row = await this.datasource.findEntryByClientId(taskId, clientId);

    return row ? toGoalEntry(row) : null;
  }

  async findSeries(taskId: string, from: string, to: string): Promise<RoutineGoalDay[]> {
    return (await this.datasource.findSeries(taskId, from, to)).map(toGoalDay);
  }

  async insertEntry(
    write: GoalEntryWrite,
  ): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry }> {
    const { day, entry } = await this.datasource.insertEntry(write, uuidV4());

    return { day: toGoalDay(day), entry: toGoalEntry(entry) };
  }

  private mapped(
    found: {
      day: Parameters<typeof toGoalDay>[0];
      entry: Parameters<typeof toGoalEntry>[0];
    } | null,
  ): { day: RoutineGoalDay; entry: RoutineGoalEntry } | null {
    return found ? { day: toGoalDay(found.day), entry: toGoalEntry(found.entry) } : null;
  }

  async setDayGoal(
    taskId: string,
    dueDate: string,
    goalCents: number,
  ): Promise<null | RoutineGoalDay> {
    const row = await this.datasource.setDayGoal(taskId, dueDate, goalCents);

    return row ? toGoalDay(row) : null;
  }
}

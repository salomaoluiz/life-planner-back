import { Inject } from '@nestjs/common';

import {
  GetTasksStockDemandsInput,
  GetTasksStockDemandsSchema,
} from '@routine/application/dto/Stock';
import { IRoutineStockRepository } from '@routine/domain/repository';
import { averagePerDay } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface StockDemandRow {
  dailyQuantity: number;
  itemId: string;
  sourceId: string;
  sourceType: 'ROUTINE_TASK';
  unit: 'kilogram' | 'liter' | 'unit';
  until: null | string;
}
export interface TasksStockDemands {
  rows: StockDemandRow[];
  sources: { sourceId: string; sourceType: 'ROUTINE_TASK' }[];
}

const DECIMALS = 1e6;

// Spec 186 FR 21: the daily demand each active task puts on its items (link quantity x due days per day, until the task end date).
// Archived tasks and routines, ONCE tasks and tasks that already ended produce no row; every requested id is a source, so a task that
// was archived, unlinked or deleted clears the rows it had.
export class GetTasksStockDemandsUseCase implements UseCaseWithParams<
  GetTasksStockDemandsInput,
  TasksStockDemands
> {
  constructor(@Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository) {}

  async execute(params: GetTasksStockDemandsInput): Promise<TasksStockDemands> {
    const input = validate(GetTasksStockDemandsSchema, params);
    const sources = input.taskIds.map((sourceId) => ({
      sourceId,
      sourceType: 'ROUTINE_TASK' as const,
    }));

    if (input.taskIds.length === 0) {
      return { rows: [], sources };
    }

    const tasks = await this.stock.findDemandTasks(input.taskIds);
    const rows: StockDemandRow[] = [];

    for (const task of tasks) {
      const perDay = task.taskArchived || task.routineArchived ? 0 : averagePerDay(task);

      if (perDay === 0 || (task.endDate !== null && task.endDate < input.today)) {
        continue;
      }

      for (const link of task.links) {
        rows.push({
          dailyQuantity: Math.round(link.quantity * perDay * DECIMALS) / DECIMALS,
          itemId: link.itemId,
          sourceId: task.taskId,
          sourceType: 'ROUTINE_TASK',
          unit: link.unit,
          until: task.endDate,
        });
      }
    }

    return { rows, sources };
  }
}

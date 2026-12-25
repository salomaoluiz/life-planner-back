import { Inject } from '@nestjs/common';

import {
  GetRoutineStockLabelsInput,
  GetRoutineStockLabelsSchema,
} from '@routine/application/dto/Stock';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { IRoutineStockRepository, RoutineMarkLabel } from '@routine/domain/repository';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface RoutineItemLabel {
  frequency: TaskFrequency;
  ownerId: string;
  ownerType: OwnerType;
  quantity: number;
  routineColor: string;
  routineId: string;
  routineName: string;
  taskId: string;
  taskName: string;
  unit: RoutineTaskStockLink['unit'];
}
export interface RoutineStockLabels {
  links: Map<string, RoutineItemLabel[]>;
  marks: Map<string, RoutineMarkLabel>;
}

// Spec 186 FR 16-20: what the stock screens print about routines: the task of a movement (by mark) and the tasks that take an item
// out (by item). One repository read per requested kind. The links of archived tasks and routines and of owners the viewer cannot
// read are hidden; a mark label is only asked for movements of items the viewer already reads.
export class GetRoutineStockLabelsUseCase implements UseCaseWithParams<
  GetRoutineStockLabelsInput,
  RoutineStockLabels
> {
  constructor(@Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository) {}

  async execute(params: GetRoutineStockLabelsInput): Promise<RoutineStockLabels> {
    const input = validate(GetRoutineStockLabelsSchema, params);
    const [marks, links] = await Promise.all([
      this.readMarks(input.markIds ?? []),
      this.readLinks(input.itemIds ?? [], input.accessibleOwners),
    ]);

    return { links, marks };
  }

  private async readLinks(
    itemIds: string[],
    accessibleOwners: GetRoutineStockLabelsInput['accessibleOwners'],
  ): Promise<Map<string, RoutineItemLabel[]>> {
    const links = new Map<string, RoutineItemLabel[]>();

    if (itemIds.length === 0) {
      return links;
    }

    for (const row of await this.stock.findLinksByItems(itemIds)) {
      if (
        row.taskArchived ||
        row.routineArchived ||
        !hasOwnerAccess(accessibleOwners, { owner: row.ownerType, ownerId: row.ownerId })
      ) {
        continue;
      }

      const list = links.get(row.itemId) ?? [];

      list.push({
        frequency: row.frequency,
        ownerId: row.ownerId,
        ownerType: row.ownerType,
        quantity: row.quantity,
        routineColor: row.routineColor,
        routineId: row.routineId,
        routineName: row.routineName,
        taskId: row.taskId,
        taskName: row.taskName,
        unit: row.unit,
      });
      links.set(row.itemId, list);
    }

    return links;
  }

  private async readMarks(markIds: string[]): Promise<Map<string, RoutineMarkLabel>> {
    if (markIds.length === 0) {
      return new Map();
    }

    return new Map(
      (await this.stock.findMarkLabels(markIds)).map((label) => [label.markId, label]),
    );
  }
}

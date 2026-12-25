import { ForbiddenException, Inject } from '@nestjs/common';

import { MaintenanceQueryInput, MaintenanceQuerySchema } from '@routine/application/dto/Room';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoomRef } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { RoutineStockMode } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { addDays } from '@routine/domain/service/LocalDay';
import {
  buildMaintenanceList,
  MAINTENANCE_WINDOW_DAYS,
  MaintenanceItem,
  MaintenanceResult,
} from '@routine/domain/service/MaintenanceList';
import { isMaintenance } from '@routine/domain/service/MaintenanceRule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// An item as the API shows it: the task itself stays inside; the names come from the loader (never e-mails).
export interface MaintenanceData {
  counts: MaintenanceResult['counts'];
  // The readable owners the list covers; the API layer adds the family names.
  owners: { id: string; readOnly: boolean; type: OwnerType }[];
  rooms: RoomRef[];
  routines: { color: string; icon: string; id: string; name: string }[];
  sections: {
    later: MaintenanceItemView[];
    overdue: MaintenanceItemView[];
    soon: MaintenanceItemView[];
  };
  today: string;
}
export type MaintenanceItemView = {
  lastDone: ({ doneByName: null | string } & Exclude<MaintenanceItem['lastDone'], null>) | null;
  ownerId: string;
  ownerType: OwnerType;
  // Spec 186: the stock links of the task and when they are taken out (the API layer adds the stock state).
  stockLinks: RoutineTaskStockLink[];
  stockMode: RoutineStockMode;
} & Omit<MaintenanceItem, 'lastDone' | 'task'>;

// Spec 185 FR 20-23: the maintenance tasks of the readable owners (archived families read only). Reads: the day tasks, ONE marks
// statement and ONE call for the done-by names; sections, dates and sorting are pure (`MaintenanceList`).
export class GetMaintenanceListUseCase implements UseCaseWithParams<
  MaintenanceQueryInput,
  MaintenanceData
> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: MaintenanceQueryInput): Promise<MaintenanceData> {
    const input = validate(MaintenanceQuerySchema, params);
    const { today } = input.clock;

    return withRoutineErrors(async () => {
      const owners =
        input.ownerId === undefined
          ? input.accessibleOwners
          : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

      if (owners.length === 0) {
        throw new ForbiddenException();
      }

      const loaded = await this.marks.findDayTasks(owners);
      const candidates = loaded.filter((task) => isMaintenance(task).value);
      const found = await this.marks.findMaintenanceMarks({
        from: addDays(today, -MAINTENANCE_WINDOW_DAYS),
        taskIds: candidates.map((task) => task.id),
        to: today,
      });
      const tasks = attachFloating(candidates, [...found.latest.values(), ...found.window]);
      const readOnlyOwnerIds = new Set(
        input.accessibleOwners
          .filter((access) => isOwnerArchived(input.accessibleOwners, access))
          .map((access) => access.ownerId),
      );
      const result = buildMaintenanceList({
        lastDoneByTask: found.lastDone,
        readOnlyOwnerIds,
        roomId: input.roomId,
        tasks,
        today,
        windowMarks: found.window,
      });
      const all = [...result.sections.overdue, ...result.sections.soon, ...result.sections.later];
      const doneByIds = [
        ...new Set(
          all.flatMap((item) => (item.lastDone?.doneById ? [item.lastDone.doneById] : [])),
        ),
      ];
      const names =
        doneByIds.length === 0 ? new Map<string, string>() : await input.loadUserNames(doneByIds);
      function view(item: MaintenanceItem): MaintenanceItemView {
        const { lastDone, task, ...rest } = item;

        return {
          ...rest,
          lastDone: lastDone
            ? {
                ...lastDone,
                doneByName: lastDone.doneById ? (names.get(lastDone.doneById) ?? null) : null,
              }
            : null,
          ownerId: task.routine.ownerId,
          ownerType: task.routine.ownerType,
          stockLinks: task.stockLinks,
          stockMode: task.stockMode,
        };
      }
      const rooms = new Map<string, RoomRef>();
      const routines = new Map<string, MaintenanceData['routines'][number]>();

      for (const item of all) {
        const { room, routine } = item.task;

        if (room) {
          rooms.set(room.id, {
            color: room.color,
            icon: room.icon,
            id: room.id,
            name: room.name,
            position: room.position,
          });
        }

        routines.set(routine.id, {
          color: routine.color,
          icon: routine.icon,
          id: routine.id,
          name: routine.name,
        });
      }

      return {
        counts: result.counts,
        owners: owners.map((access) => ({
          id: access.ownerId,
          readOnly: access.archived === true,
          type: access.owner,
        })),
        rooms: [...rooms.values()].sort(
          (a, b) => a.position - b.position || a.id.localeCompare(b.id),
        ),
        routines: [...routines.values()],
        sections: {
          later: result.sections.later.map(view),
          overdue: result.sections.overdue.map(view),
          soon: result.sections.soon.map(view),
        },
        today,
      };
    });
  }
}

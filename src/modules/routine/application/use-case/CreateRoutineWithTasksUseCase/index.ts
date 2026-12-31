import { Inject } from '@nestjs/common';

import {
  CreateRoutineWithTasksInput,
  CreateRoutineWithTasksSchema,
} from '@routine/application/dto/Template';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { prepareRoutineCreate } from '@routine/application/service/RoutineCreate';
import { RoutineSummaryView, toSummaryView } from '@routine/domain/entity/RoutineEntity';
import { IRoutineRepository, IRoutineRoomRepository } from '@routine/domain/repository';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { applyTemplateTasks } from '@routine/domain/service/TemplateTaskApply';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const PREVIEW_SIZE = 3;

// Spec 184 FR 13: a routine and its tasks in ONE transaction. The 173 checks come from `prepareRoutineCreate` (the same path as
// `CreateRoutineUseCase`) and run before any insert; the task rules run before it too.
export class CreateRoutineWithTasksUseCase implements UseCaseWithParams<
  CreateRoutineWithTasksInput,
  { roomsCreated: string[]; routine: RoutineSummaryView; taskCount: number }
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
  ) {}

  async execute(
    params: CreateRoutineWithTasksInput,
  ): Promise<{ roomsCreated: string[]; routine: RoutineSummaryView; taskCount: number }> {
    const input = validate(CreateRoutineWithTasksSchema, params);

    return withRoutineErrors(async () => {
      const write = await prepareRoutineCreate({ ...input, routines: this.routines });
      // Spec 185: a task that names a room needs the owner's rooms (seeded first, else the first read would collide with the new ones).
      const rooms = input.tasks.some((task) => task.room)
        ? ((await seedIfNeeded(this.rooms, input.ownerType, input.ownerId, input.locale)) ??
          (await this.rooms.list(input.ownerType, input.ownerId)))
        : [];
      const { roomsToCreate, writes } = applyTemplateTasks({
        duplicates: 'FAIL',
        existingNames: [],
        ownerType: input.ownerType,
        rooms,
        tasks: input.tasks,
        today: input.clock.today,
      });
      const created = await this.routines.createRoutineWithTasks(write, writes, input.userId);
      const preview = [...created.tasks]
        .sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)) || a.id.localeCompare(b.id))
        .slice(0, PREVIEW_SIZE)
        .map((task) => task.name);

      return {
        roomsCreated: roomsToCreate.map((room) => room.name),
        routine: toSummaryView(
          created.routine,
          { assigneeIds: [], taskCount: created.tasks.length, taskPreview: preview },
          input.accessibleOwners,
        ),
        taskCount: created.tasks.length,
      };
    });
  }
}

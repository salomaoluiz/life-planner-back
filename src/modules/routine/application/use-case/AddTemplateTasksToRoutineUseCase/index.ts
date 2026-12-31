import { Inject } from '@nestjs/common';

import { AddTemplateTasksInput, AddTemplateTasksSchema } from '@routine/application/dto/Template';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import {
  assertRoutineWritable,
  loadReadableRoutine,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS } from '@routine/domain/enum';
import { IRoutineRepository, IRoutineRoomRepository } from '@routine/domain/repository';
import { applyTemplateTasks } from '@routine/domain/service/TemplateTaskApply';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184 FR 16: the tasks of a template added to an active routine. The names and the count are read UNDER the routine row lock
// (two simultaneous adds queue), repeated names are skipped, the 100 task ceiling is checked for the whole batch.
export class AddTemplateTasksToRoutineUseCase implements UseCaseWithParams<
  AddTemplateTasksInput,
  { created: RoutineTaskEntity[]; roomsCreated: string[]; skipped: string[] }
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
  ) {}

  async execute(
    params: AddTemplateTasksInput,
  ): Promise<{ created: RoutineTaskEntity[]; roomsCreated: string[]; skipped: string[] }> {
    const input = validate(AddTemplateTasksSchema, params);

    return withRoutineErrors(async () => {
      const routine = await loadReadableRoutine(
        this.routines,
        input.accessibleOwners,
        input.routineId,
      );

      assertRoutineWritable(routine, input.accessibleOwners);

      const rooms = input.tasks.some((task) => task.room)
        ? ((await seedIfNeeded(this.rooms, routine.owner, routine.ownerId, input.locale)) ??
          (await this.rooms.list(routine.owner, routine.ownerId)))
        : [];
      let roomsCreated: string[] = [];
      let skipped: string[] = [];
      const created = await this.routines.createTasksLocked(
        routine.id,
        input.userId,
        ({ count, names }) => {
          const applied = applyTemplateTasks({
            capacity: { count, limit: ROUTINE_LIMITS.tasks },
            duplicates: 'SKIP',
            existingNames: names,
            ownerType: routine.owner,
            rooms,
            tasks: input.tasks,
            today: input.clock.today,
          });

          roomsCreated = applied.roomsToCreate.map((room) => room.name);
          skipped = applied.skipped;

          return applied.writes;
        },
      );

      return { created, roomsCreated, skipped };
    });
  }
}

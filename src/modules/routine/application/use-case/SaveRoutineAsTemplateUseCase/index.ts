import { ForbiddenException, Inject, NotFoundException } from '@nestjs/common';

import { SaveAsTemplateInput, SaveAsTemplateSchema } from '@routine/application/dto/Template';
import {
  ensureOwnerWritable,
  loadReadableRoutine,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineTemplateEntity,
  RoutineTemplateView,
  templateItemData,
  toTemplateView,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { ROUTINE_LIMITS, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  IRoutineRepository,
  IRoutineRoomRepository,
  IRoutineTemplateRepository,
} from '@routine/domain/repository';
import {
  assertTemplateLimit,
  assertTemplateName,
} from '@routine/domain/service/RoutineTemplateRules';
import { templateTasksFromRoutine } from '@routine/domain/service/TemplateFromRoutine';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184 FR 18-20: a routine saved as a new template (any owner the caller writes) or replacing one (tasks, color and icon; name, owner
// and description stay). An archived routine is refused; a routine of an archived family still saves (it writes nothing to the routine).
export class SaveRoutineAsTemplateUseCase implements UseCaseWithParams<
  SaveAsTemplateInput,
  { created: boolean; template: RoutineTemplateView }
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
  ) {}

  private async createNew(params: {
    description: null | string | undefined;
    name: string;
    routine: { color: string; description: null | string; icon: string };
    target: { owner: RoutineTemplateEntity['owner']; ownerId: string };
    tasks: Parameters<IRoutineTemplateRepository['create']>[1];
    userId: string;
  }): Promise<RoutineTemplateEntity> {
    const { routine, target } = params;
    const name = assertTemplateName(params.name);

    assertTemplateLimit(await this.templates.countByOwner(target.owner, target.ownerId));

    if (await this.templates.existsName(target.owner, target.ownerId, name)) {
      throw new RoutineError(
        RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
        'A template with this name exists',
      );
    }

    return this.templates.create(
      {
        color: routine.color,
        description: params.description === undefined ? routine.description : params.description,
        icon: routine.icon,
        name,
        owner: target.owner,
        ownerId: target.ownerId,
      },
      params.tasks,
      params.userId,
    );
  }

  async execute(
    params: SaveAsTemplateInput,
  ): Promise<{ created: boolean; template: RoutineTemplateView }> {
    const input = validate(SaveAsTemplateSchema, params);

    return withRoutineErrors(async () => {
      const routine = await loadReadableRoutine(
        this.routines,
        input.accessibleOwners,
        input.routineId,
      );

      if (routine.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The routine is archived');
      }

      const request = input.input;
      const target =
        request.mode === 'NEW'
          ? { owner: request.ownerType, ownerId: request.ownerId }
          : await this.replaceTarget(request.templateId, input.accessibleOwners);

      if (!hasOwnerAccess(input.accessibleOwners, target)) {
        throw request.mode === 'NEW' ? new ForbiddenException() : new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, target);

      const found = await this.routines.findTasksByRoutine(routine.id, ROUTINE_LIMITS.tasks);
      // Spec 185: the room NAMES of the tasks travel (read only when a task has a room).
      const roomList = found.some((task) => task.roomId !== null)
        ? await this.rooms.list(routine.owner, routine.ownerId)
        : [];
      const tasks = templateTasksFromRoutine({
        ownerType: routine.owner,
        rooms: roomList,
        tasks: found,
      });

      if (tasks.length === 0) {
        throw new RoutineError(
          RoutineErrorCode.ROUTINE_TEMPLATE_EMPTY,
          'The routine has no active task',
        );
      }

      const saved: RoutineTemplateEntity =
        request.mode === 'NEW'
          ? await this.createNew({
              description: request.description,
              name: request.name,
              routine,
              target,
              tasks,
              userId: input.userId,
            })
          : await this.templates.replaceTasks(request.templateId, {
              color: routine.color,
              icon: routine.icon,
              tasks,
            });

      return {
        created: request.mode === 'NEW',
        template: toTemplateView(saved, templateItemData(tasks), input.accessibleOwners),
      };
    });
  }

  // The template to replace: unknown or unreadable is a 404 (never confirm other owners' ids).
  private async replaceTarget(
    templateId: string,
    accessibleOwners: Parameters<typeof hasOwnerAccess>[0],
  ): Promise<{ owner: RoutineTemplateEntity['owner']; ownerId: string }> {
    const template = await this.templates.findById(templateId);

    if (!template || !hasOwnerAccess(accessibleOwners, template)) {
      throw new NotFoundException();
    }

    return { owner: template.owner, ownerId: template.ownerId };
  }
}

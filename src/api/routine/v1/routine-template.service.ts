import { Injectable } from '@nestjs/common';

import { DeferredJson } from '@api/activity/ActivityRecorder';
import {
  BatchTasksApiType,
  BatchTasksBodyApiSchema,
  PresetTaskApiType,
  RoutineCreatedApiType,
  SaveAsTemplateBodyApiSchema,
  TemplateItemApiType,
  TemplateNameApiSchema,
  TemplateReadApiType,
  TemplatesApiType,
  TemplatesQueryApiSchema,
  TemplateTaskApiType,
  TemplateWriteApiType,
  UpdateTemplateBodyApiSchema,
} from '@api/routine/v1/dto/routine-template.dto';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { toGoalOutput } from '@api/routine/v1/routine-goal-output';
import { toRoutineOutput, toTaskOutput } from '@api/routine/v1/routine-output';
import { AddTemplateTasksToRoutineUseCase } from '@routine/application/use-case/AddTemplateTasksToRoutineUseCase';
import { CreateRoutineWithTasksUseCase } from '@routine/application/use-case/CreateRoutineWithTasksUseCase';
import { DeleteRoutineTemplateUseCase } from '@routine/application/use-case/DeleteRoutineTemplateUseCase';
import { GetRoutineTemplateUseCase } from '@routine/application/use-case/GetRoutineTemplateUseCase';
import { ListRoutineTemplatesUseCase } from '@routine/application/use-case/ListRoutineTemplatesUseCase';
import { SaveRoutineAsTemplateUseCase } from '@routine/application/use-case/SaveRoutineAsTemplateUseCase';
import { UpdateRoutineTemplateUseCase } from '@routine/application/use-case/UpdateRoutineTemplateUseCase';
import {
  RoutineTemplateTaskEntity,
  RoutineTemplateView,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { PresetTask } from '@routine/domain/service/RoutineTemplatePresets';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;

function toTemplateItem(
  view: RoutineTemplateView,
  familyNames: Map<string, string>,
): TemplateItemApiType {
  return {
    canWrite: view.canWrite,
    color: view.color,
    description: view.description,
    icon: view.icon,
    id: view.id,
    name: view.name,
    owner: {
      id: view.ownerId,
      name: view.owner === OwnerType.FAMILY ? (familyNames.get(view.ownerId) ?? '') : '',
      type: view.owner,
    },
    taskCount: view.taskCount,
    taskPreview: view.taskPreview,
  };
}
// Spec 185: a saved template task carries its room NAME, the mode and the stored maintenance choice.
function toTemplateTask(
  task: Pick<
    RoutineTemplateTaskEntity,
    | 'frequency'
    | 'goal'
    | 'maintenance'
    | 'name'
    | 'notes'
    | 'room'
    | 'scheduleMode'
    | 'time'
    | 'weight'
  >,
): TemplateTaskApiType {
  return {
    frequency: task.frequency,
    ...(task.goal ? { goal: toGoalOutput(task.goal) } : {}),
    maintenance: task.maintenance,
    name: task.name,
    notes: task.notes,
    room: task.room,
    scheduleMode: task.scheduleMode,
    time: task.time,
    weight: task.weight,
  };
}
// A preset task carries its room as `{ key, name }` (the name localized at read).
function toPresetTask(task: PresetTask): PresetTaskApiType {
  return { ...toTemplateTask({ ...task, room: null }), room: task.room };
}

// Spec 184: the API resolves the caller, the owners they read, the clock and the icon catalog; the rules live in the use cases.
@Injectable()
export class RoutineTemplateService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly listRoutineTemplatesUseCase: ListRoutineTemplatesUseCase,
    private readonly getRoutineTemplateUseCase: GetRoutineTemplateUseCase,
    private readonly saveRoutineAsTemplateUseCase: SaveRoutineAsTemplateUseCase,
    private readonly updateRoutineTemplateUseCase: UpdateRoutineTemplateUseCase,
    private readonly deleteRoutineTemplateUseCase: DeleteRoutineTemplateUseCase,
    private readonly addTemplateTasksToRoutineUseCase: AddTemplateTasksToRoutineUseCase,
    private readonly createRoutineWithTasksUseCase: CreateRoutineWithTasksUseCase,
  ) {}

  // POST /routines/:id/tasks/batch: the tasks of a template (or any list) added in one locked write.
  async batchTasks(userId: string, routineId: string, body: Body): Promise<BatchTasksApiType> {
    const input = validate(BatchTasksBodyApiSchema, body);
    const { accessibleOwners } = await this.context.access(userId);
    const { minutes, today } = await this.context.clock(userId);
    const { created, roomsCreated, skipped } = await this.addTemplateTasksToRoutineUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      locale: input.locale,
      routineId,
      tasks: input.tasks,
      userId,
    });

    return {
      created: created.length,
      items: created.map((task) => toTaskOutput(task)),
      roomsCreated,
      skipped,
    };
  }

  // POST /routines with `tasks`: `templateName` only feeds the history entry, so it is not part of the use case input.
  async createWithTasks(userId: string, body: Body): Promise<RoutineCreatedApiType> {
    const { templateName, ...rest } = body;

    validate(TemplateNameApiSchema, templateName);

    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const { minutes, today } = await this.context.clock(userId);
    const result = await this.createRoutineWithTasksUseCase.execute({
      ...rest,
      accessibleOwners,
      clock: { minutes, today },
      iconCatalog: await this.context.iconCatalog(rest.icon),
      userId,
    } as never);

    return {
      item: toRoutineOutput(result.routine, familyNames),
      roomsCreated: result.roomsCreated,
      taskCount: result.taskCount,
    };
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.deleteRoutineTemplateUseCase.execute({
      accessibleOwners: (await this.context.access(userId)).accessibleOwners,
      id,
    });
  }

  async get(userId: string, id: string): Promise<TemplateReadApiType> {
    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const { tasks, template } = await this.getRoutineTemplateUseCase.execute({
      accessibleOwners,
      id,
    });

    return {
      canWrite: template.canWrite,
      template: { ...toTemplateItem(template, familyNames), tasks: tasks.map(toTemplateTask) },
    };
  }

  async list(userId: string, query: Body): Promise<TemplatesApiType> {
    const { locale } = validate(TemplatesQueryApiSchema, query);
    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const result = await this.listRoutineTemplatesUseCase.execute({ accessibleOwners, locale });

    return {
      groups: result.groups,
      items: result.items.map((item) => toTemplateItem(item, familyNames)),
      presets: result.presets.map((preset) => ({
        color: preset.color,
        description: preset.description,
        group: preset.group,
        icon: preset.icon,
        key: preset.key,
        name: preset.name,
        tasks: preset.tasks.map(toPresetTask),
      })),
    };
  }

  // NEW answers 201 and REPLACE 200: the status depends on the body, so the answer goes out after the history entry committed.
  async saveAsTemplate(userId: string, routineId: string, body: Body): Promise<DeferredJson> {
    const input = validate(SaveAsTemplateBodyApiSchema, body);
    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const { created, template } = await this.saveRoutineAsTemplateUseCase.execute({
      accessibleOwners,
      input,
      routineId,
      userId,
    });
    const output: TemplateWriteApiType = { template: toTemplateItem(template, familyNames) };

    return new DeferredJson(created ? 201 : 200, output);
  }

  async update(userId: string, id: string, body: Body): Promise<TemplateWriteApiType> {
    const input = validate(UpdateTemplateBodyApiSchema, body);
    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const template = await this.updateRoutineTemplateUseCase.execute({
      accessibleOwners,
      id,
      ...input,
    });

    return { template: toTemplateItem(template, familyNames) };
  }
}

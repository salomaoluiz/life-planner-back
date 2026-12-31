import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import { RoutineCreatedOutput } from '@api/routine/v1/dto/routine-template.dto';
import {
  ListQuerySchema,
  RoutineDetailOutput,
  RoutineItemOutput,
  RoutinesOutput,
  TaskItemOutput,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 173: routines of a user or a family. The task routes under `routines/tasks/:taskId` live in
// `RoutineTaskController`, registered first, so `tasks` is never read as a routine id.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineController {
  constructor(private readonly routineService: RoutineService) {}

  // Spec 184: with `tasks` the routine and its tasks are created together (one history entry with the task group, `templateName` in
  // the entry); without it the answer is exactly `{ item }`.
  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE,
    extra: (context) => {
      const name = (context.body as Body | undefined)?.templateName;

      return typeof name === 'string' ? { templateName: name } : {};
    },
    group: (context) =>
      Array.isArray((context.body as Body | undefined)?.tasks)
        ? { id: fromResponse('item.id')(context), kind: ActivityGroupKind.ROUTINE_TASKS }
        : undefined,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: RoutineCreatedOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.routineService.create(req.user.id, body);
  }

  @Post(':id/tasks')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_TASK,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: TaskItemOutput })
  async createTask(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.routineService.createTask(req.user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.routineService.delete(req.user.id, id);
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: RoutineDetailOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.routineService.get(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: RoutinesOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.routineService.list(req.user.id, validate(ListQuerySchema, query));
  }

  // Archive, reactivate and the move to a family are updates of the routine.
  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: RoutineItemOutput })
  async update(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.routineService.update(req.user.id, id, body);
  }
}

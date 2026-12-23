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

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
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

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: RoutineItemOutput })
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

import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam } from '@api/activity/descriptors';
import {
  OccurrenceDateParamApiSchema,
  OwnerChangeOutput,
  SetOwnerBodyApiSchema,
  TaskHistoryOutput,
  TaskHistoryQueryApiSchema,
  TaskItemOutput,
  TaskTurnsOutput,
  TaskTurnsQueryApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Query = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 173: the task routes. Listed before `RoutineController` in the module so `routines/tasks/:taskId` never meets
// `routines/:id`; both take a `ParseUUIDPipe` as a second guard.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines/tasks',
  version: '1',
})
export class RoutineTaskController {
  constructor(private readonly routineService: RoutineService) {}

  @Delete(':taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE_TASK,
    idFrom: fromParam('taskId'),
  })
  async delete(@Request() req: Req, @Param('taskId', ParseUUIDPipe) taskId: string) {
    await this.routineService.deleteTask(req.user.id, taskId);
  }

  // Spec 177 FR 15: any member changes the owner of one occurrence. The history id is `<taskId>:<dueDate>`; an update that
  // changes nothing records nothing.
  @Put(':taskId/occurrences/:dueDate/owner')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TURN_OVERRIDE,
    idFrom: (context) => `${context.params.taskId}:${context.params.dueDate}`,
  })
  @ZodResponse({ status: 200, type: OwnerChangeOutput })
  async setOwner(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('dueDate') dueDate: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.routineService.setOwner(
      req.user.id,
      taskId,
      validate(OccurrenceDateParamApiSchema, dueDate),
      validate(SetOwnerBodyApiSchema, body),
    );
  }

  // Spec 182: the month calendar, streak, record, completion rate and doers of one task (archived tasks are readable).
  @Get(':taskId/history')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: TaskHistoryOutput })
  async history(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query() query: Query,
  ) {
    return this.routineService.taskHistory(
      req.user.id,
      taskId,
      validate(TaskHistoryQueryApiSchema, query),
    );
  }

  // Spec 177 decision 3: the owner, override and request of each due date of one task (the +-7 of the day read is not enough).
  @Get(':taskId/turns')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: TaskTurnsOutput })
  async turns(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query() query: Query,
  ) {
    return this.routineService.taskTurns(
      req.user.id,
      taskId,
      validate(TaskTurnsQueryApiSchema, query),
    );
  }

  @Patch(':taskId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TASK,
    idFrom: fromParam('taskId'),
  })
  @ZodResponse({ status: 200, type: TaskItemOutput })
  async update(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() body: Body,
  ) {
    return this.routineService.updateTask(req.user.id, taskId, body);
  }
}

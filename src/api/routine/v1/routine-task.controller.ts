import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam } from '@api/activity/descriptors';
import { TaskItemOutput } from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';

type Body = Record<string, unknown>;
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

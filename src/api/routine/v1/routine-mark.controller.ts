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
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import {
  DayOutput,
  DayQueryApiSchema,
  MarkItemOutput,
  WeekOutput,
  WeekQueryApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { markId } from '@routine/domain/service/MarkRules';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 174: the day of occurrences and the marks (done, skipped, undo). Listed first in the module so `routines/day`
// and `routines/tasks/:taskId/marks/:dueDate` never meet `routines/:id` or the task controller.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineMarkController {
  constructor(private readonly routineService: RoutineService) {}

  @Get('day')
  @ZodResponse({ status: 200, type: DayOutput })
  async day(@Request() req: Req, @Query() query: Body) {
    return this.routineService.day(req.user.id, validate(DayQueryApiSchema, query));
  }

  // Spec 178: the week grid; static like `day`, so it never meets `routines/:id`.
  @Delete('tasks/:taskId/marks/:dueDate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE_TASK_MARK,
    idFrom: (context) => markId(context.params.taskId, context.params.dueDate),
    // Undo without a mark is a no-op: nothing to record.
    skipWhen: (_context, before) => before === null,
  })
  async delete(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('dueDate') dueDate: string,
  ) {
    await this.routineService.deleteMark(req.user.id, taskId, dueDate);
  }

  @Get('week')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: WeekOutput })
  async week(@Request() req: Req, @Query() query: Body) {
    return this.routineService.week(req.user.id, validate(WeekQueryApiSchema, query));
  }

  // The same entry-action pattern as the spec 146 budget `PUT`: a CREATE when no mark existed, else an UPDATE.
  @Put('tasks/:taskId/marks/:dueDate')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TASK_MARK,
    entryAction: (_context, snapshots) =>
      snapshots.before ? ActivityAction.UPDATE : ActivityAction.CREATE,
    idFrom: (context) => markId(context.params.taskId, context.params.dueDate),
  })
  @ZodResponse({ status: 200, type: MarkItemOutput })
  async setMark(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('dueDate') dueDate: string,
    @Body() body: Body,
  ) {
    return this.routineService.setMark(req.user.id, taskId, dueDate, body);
  }
}

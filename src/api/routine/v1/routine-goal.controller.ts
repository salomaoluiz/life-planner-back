import { Body, Controller, Delete, Get, Header, Param, Post, Request, Res } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import {
  AddGoalEntryBodyApiSchema,
  GoalDayParamsApiSchema,
  GoalDayViewOutput,
  GoalEntryCreatedOutput,
  GoalEntryDeletedOutput,
  GoalEntryParamApiSchema,
  GoalLastDeletedOutput,
} from '@api/routine/v1/dto/routine-goal.dto';
import { RoutineGoalService } from '@api/routine/v1/routine-goal.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Params = Record<string, unknown>;
type Req = JwtPayload & Request;
interface StatusResponse {
  status: (code: number) => unknown;
}

// Spec 191: the entries of a goal day. Listed BEFORE `RoutineController` so `routines/tasks/:taskId/goal-days/...` and
// `routines/goal-entries/:entryId` are never read as `routines/:id`. No route records history (FR 24): an entry and the auto mark it
// causes are frequent and personal.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineGoalController {
  constructor(private readonly goalService: RoutineGoalService) {}

  // 201 with the new entry; a replayed `clientId` answers 200 with the stored one.
  @Post('tasks/:taskId/goal-days/:dueDate/entries')
  @ZodResponse({ status: 201, type: GoalEntryCreatedOutput })
  async addEntry(
    @Request() req: Req,
    @Param() params: Params,
    @Body() body: Body,
    @Res({ passthrough: true }) response: StatusResponse,
  ) {
    const { dueDate, taskId } = validate(GoalDayParamsApiSchema, params);
    const result = await this.goalService.addEntry(
      req.user.id,
      taskId,
      dueDate,
      validate(AddGoalEntryBodyApiSchema, body),
    );

    response.status(result.status);

    return result.body;
  }

  @Get('tasks/:taskId/goal-days/:dueDate')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: GoalDayViewOutput })
  async day(@Request() req: Req, @Param() params: Params) {
    const { dueDate, taskId } = validate(GoalDayParamsApiSchema, params);

    return this.goalService.day(req.user.id, taskId, dueDate);
  }

  @Delete('goal-entries/:entryId')
  @ZodResponse({ status: 200, type: GoalEntryDeletedOutput })
  async deleteEntry(@Request() req: Req, @Param() params: Params) {
    const { entryId } = validate(GoalEntryParamApiSchema, params);

    return this.goalService.deleteEntry(req.user.id, entryId);
  }

  @Delete('tasks/:taskId/goal-days/:dueDate/entries/last')
  @ZodResponse({ status: 200, type: GoalLastDeletedOutput })
  async deleteLast(@Request() req: Req, @Param() params: Params) {
    const { dueDate, taskId } = validate(GoalDayParamsApiSchema, params);

    return this.goalService.deleteLast(req.user.id, taskId, dueDate);
  }
}

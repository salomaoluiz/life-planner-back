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
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { ActivityContext, RecordsActivity } from '@api/activity/ActivityRecorder';
import {
  DayOutput,
  DayQueryApiSchema,
  HomeOutput,
  HomeQueryApiSchema,
  MarkItemApiType,
  MarkItemOutput,
  OverdueOutput,
  OverdueQueryApiSchema,
  PersonReportOutput,
  PersonReportParamApiSchema,
  PersonReportQueryApiSchema,
  ReportOutput,
  ReportQueryApiSchema,
  SkipBatchBodyApiSchema,
  SkipBatchOutput,
  WeekOutput,
  WeekQueryApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { markId } from '@routine/domain/service/MarkRules';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;

// Spec 179: the one entry of a skip batch lists every mark the request wrote (task and the first to last date of the body).
type Req = JwtPayload & Request;

function batchRange(context: ActivityContext): { from: string; to: string } | undefined {
  const parsed = SkipBatchBodyApiSchema.safeParse(context.body);

  if (!parsed.success) {
    return undefined;
  }

  const dates = [...parsed.data.dueDates].sort();

  return { from: dates[0], to: dates[dates.length - 1] };
}

// Spec 186 FR 25: what the mark took out of the stock goes into its history entry (names and quantities of the response); the
// stock itself records no entry for it.
export function consumptionExtra(context: ActivityContext): Record<string, unknown> {
  const consumption = (context.response as MarkItemApiType | undefined)?.consumption ?? [];

  return consumption.length === 0
    ? {}
    : {
        consumption: consumption.map((entry) => ({
          consumed: entry.consumed,
          name: entry.description,
          ...(entry.skipped === undefined ? {} : { skipped: entry.skipped }),
          unit: entry.unit,
        })),
      };
}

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

  // Spec 181: the Home card; static, so it is never read as `routines/:id` (this controller comes before the routine one).
  @Get('home')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: HomeOutput })
  async home(@Request() req: Req, @Query() query: Body) {
    return this.routineService.home(req.user.id, validate(HomeQueryApiSchema, query));
  }

  // Spec 179: everything overdue and missed; static, so it is never read as `routines/:id`.
  @Get('overdue')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: OverdueOutput })
  async overdue(@Request() req: Req, @Query() query: Body) {
    return this.routineService.overdue(req.user.id, validate(OverdueQueryApiSchema, query));
  }

  // Spec 183: the summary report; static, so it is never read as `routines/:id` (this controller comes before the routine one).
  @Get('report')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: ReportOutput })
  async report(@Request() req: Req, @Query() query: Body) {
    return this.routineService.report(req.user.id, validate(ReportQueryApiSchema, query));
  }

  // Spec 183: what one person did in the period (3 path segments, so it never meets `routines/:id` either).
  @Get('report/person/:userKey')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: PersonReportOutput })
  async personReport(@Request() req: Req, @Param('userKey') userKey: string, @Query() query: Body) {
    const params = validate(PersonReportParamApiSchema, { userKey });

    return this.routineService.personReport(
      req.user.id,
      params.userKey,
      validate(PersonReportQueryApiSchema, query),
    );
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

  @HttpCode(HttpStatus.OK)
  // Spec 179: skip several open dates at once, all or nothing (one transaction, one activity entry).
  @Post('tasks/:taskId/marks/skip-batch')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TASK_MARK,
    entryAction: (_context, snapshots) =>
      snapshots.before ? ActivityAction.UPDATE : ActivityAction.CREATE,
    group: (context) => {
      const range = batchRange(context);

      return {
        id: range ? `${context.params.taskId}|${range.from}|${range.to}` : undefined,
        kind: ActivityGroupKind.ROUTINE_TASK_MARKS,
      };
    },
    idFrom: (context) => {
      const range = batchRange(context);

      return range ? markId(context.params.taskId, range.from) : undefined;
    },
  })
  @ZodResponse({ status: 200, type: SkipBatchOutput })
  async skipBatch(
    @Request() req: Req,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() body: Body,
  ) {
    return this.routineService.skipBatch(
      req.user.id,
      taskId,
      validate(SkipBatchBodyApiSchema, body),
    );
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
    extra: consumptionExtra,
    // Spec 190 FR 10: the comment written with the mark is an item of the mark entry.
    group: (context) =>
      (context.body as { comment?: unknown } | undefined)?.comment === undefined
        ? undefined
        : {
            id: `${context.params.taskId}|${context.params.dueDate}`,
            kind: ActivityGroupKind.ROUTINE_MARK_COMMENTS,
          },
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

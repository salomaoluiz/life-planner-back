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
import { fromParam } from '@api/activity/descriptors';
import {
  GoalBodySchema,
  GoalOutput,
  GoalQuerySchema,
  SavingsGoalCandidatesOutput,
  TransferBodySchema,
} from '@api/travel/v1/dto/savings-goal.dto';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 161: the savings goal of a trip (one per trip, replaced whole by `PUT`). Static `savings-goal/*` paths never
// meet `:id`. Money data: `private, no-cache`, never `max-age`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripSavingsGoalController {
  constructor(private readonly tripSavingsGoalService: TripSavingsGoalService) {}

  @Get('trips/:id/savings-goal/source-candidates')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SavingsGoalCandidatesOutput })
  async candidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripSavingsGoalService.candidates(
      req.user.id,
      id,
      validate(GoalQuerySchema, query).today,
    );
  }

  @Delete('trips/:id/savings-goal/transfer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_SAVINGS_GOAL,
    idFrom: fromParam('id'),
  })
  async clearTransfer(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripSavingsGoalService.clearTransfer(req.user.id, id);
  }

  @Delete('trips/:id/savings-goal')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_SAVINGS_GOAL,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripSavingsGoalService.remove(req.user.id, id);
  }

  @Get('trips/:id/savings-goal')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: GoalOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripSavingsGoalService.get(req.user.id, id, validate(GoalQuerySchema, query).today);
  }

  @Header('Cache-Control', 'private, no-cache')
  @Put('trips/:id/savings-goal')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_SAVINGS_GOAL,
    entryAction: (_context, snapshots) =>
      snapshots.before ? ActivityAction.UPDATE : ActivityAction.CREATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: GoalOutput })
  async save(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripSavingsGoalService.save(
      req.user.id,
      id,
      validate(GoalBodySchema, body),
      validate(GoalQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Put('trips/:id/savings-goal/transfer')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_SAVINGS_GOAL,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: GoalOutput })
  async setTransfer(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripSavingsGoalService.setTransfer(
      req.user.id,
      id,
      validate(TransferBodySchema, body).recurrenceId,
      validate(GoalQuerySchema, query).today,
    );
  }
}

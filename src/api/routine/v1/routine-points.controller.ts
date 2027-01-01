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
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { ActivityContext, RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  PointsGoalBodyApiSchema,
  PointsGoalResultOutput,
  PointsLedgerOutput,
  PointsLedgerQueryApiSchema,
  PointsOverviewOutput,
  PointsQueryApiSchema,
  PointsSettingsBodyApiSchema,
  RedeemBodyApiSchema,
  RedeemResultOutput,
  RedemptionItemOutput,
  RefuseBodyApiSchema,
  RewardBodyApiSchema,
  RewardItemOutput,
  RewardPatchBodyApiSchema,
} from '@api/routine/v1/dto/routine-points.dto';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Query = Record<string, unknown>;
type Req = JwtPayload & Request;

// The family of the request: the history entry of the settings is the family's own row.
function familyOfBody(context: ActivityContext): string | undefined {
  const familyId = (context.body as { familyId?: unknown } | undefined)?.familyId;

  return typeof familyId === 'string' ? familyId : undefined;
}
function familyOfQuery(context: ActivityContext): string | undefined {
  const familyId = context.query.familyId;

  return typeof familyId === 'string' ? familyId : undefined;
}

// Spec 189: points and rewards between adults. Listed BEFORE `RoutineController` so `routines/points[...]`, `routines/rewards[...]`
// and `routines/redemptions[...]` are never read as `routines/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutinePointsController {
  constructor(private readonly pointsService: RoutinePointsService) {}

  @HttpCode(HttpStatus.OK)
  @Post('redemptions/:id/cancel')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: RedemptionItemOutput })
  async cancel(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.pointsService.cancel(req.user.id, id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('redemptions/:id/confirm')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: RedemptionItemOutput })
  async confirm(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.pointsService.confirm(req.user.id, id);
  }

  @HttpCode(HttpStatus.CREATED)
  @Post('rewards')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_REWARD,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: RewardItemOutput })
  async createReward(@Request() req: Req, @Body() body: Body) {
    return this.pointsService.createReward(req.user.id, validate(RewardBodyApiSchema, body));
  }

  @Delete('points/goal')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_POINTS_SETTINGS,
    idFrom: familyOfQuery,
  })
  async deleteGoal(@Request() req: Req, @Query() query: Query): Promise<void> {
    await this.pointsService.clearGoal(req.user.id, validate(PointsQueryApiSchema, query).familyId);
  }

  @Delete('rewards/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_REWARD,
    idFrom: fromParam('id'),
  })
  async deleteReward(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.pointsService.archiveReward(req.user.id, id);
  }

  @Get('points/ledger')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: PointsLedgerOutput })
  async ledger(@Request() req: Req, @Query() query: Query) {
    return this.pointsService.ledger(req.user.id, validate(PointsLedgerQueryApiSchema, query));
  }

  @Get('points')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: PointsOverviewOutput })
  async overview(@Request() req: Req, @Query() query: Query) {
    return this.pointsService.overview(req.user.id, validate(PointsQueryApiSchema, query).familyId);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('rewards/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_REWARD,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: RewardItemOutput })
  async patchReward(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.pointsService.updateReward(
      req.user.id,
      id,
      validate(RewardPatchBodyApiSchema, body),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('redemptions/:id/refuse')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: RedemptionItemOutput })
  async refuse(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body | undefined,
  ) {
    return this.pointsService.refuse(req.user.id, id, validate(RefuseBodyApiSchema, body ?? {}));
  }

  @HttpCode(HttpStatus.CREATED)
  @Post('rewards/:id/redemptions')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: RedeemResultOutput })
  async request(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body | undefined,
  ) {
    return this.pointsService.request(req.user.id, id, validate(RedeemBodyApiSchema, body ?? {}));
  }

  @HttpCode(HttpStatus.OK)
  @Put('points/goal')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_POINTS_SETTINGS,
    idFrom: familyOfBody,
  })
  @ZodResponse({ status: 200, type: PointsGoalResultOutput })
  async setGoal(@Request() req: Req, @Body() body: Body) {
    return this.pointsService.setGoal(req.user.id, validate(PointsGoalBodyApiSchema, body));
  }

  @HttpCode(HttpStatus.OK)
  @Put('points/settings')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_POINTS_SETTINGS,
    idFrom: familyOfBody,
  })
  @ZodResponse({ status: 200, type: PointsOverviewOutput })
  async setSettings(@Request() req: Req, @Body() body: Body) {
    return this.pointsService.setEnabled(req.user.id, validate(PointsSettingsBodyApiSchema, body));
  }
}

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
  ClosingGroupOutput,
  ClosingQuerySchema,
  ClosingViewOutput,
  PreferenceBodySchema,
} from '@api/travel/v1/dto/trip-closing.dto';
import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 163: the closing of a trip (pending items, invoice groups, kept leftover, remembered IOF). Money data:
// `private, no-cache`. Reads record nothing; keeping a leftover is an UPDATE of the trip (FR 25).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripClosingController {
  constructor(private readonly tripClosingService: TripClosingService) {}

  @Delete('trips/:id/wallets/:accountId/leftover-kept')
  @Header('Cache-Control', 'private, no-cache')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: ClosingViewOutput })
  async clearKept(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() query: Body,
  ) {
    return this.tripClosingService.setLeftoverKept(
      req.user.id,
      id,
      accountId,
      false,
      validate(ClosingQuerySchema, query).today,
    );
  }

  @Get('trips/:id/closing')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: ClosingViewOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripClosingService.view(req.user.id, id, validate(ClosingQuerySchema, query).today);
  }

  @Get('trips/:id/closing/groups/:key')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: ClosingGroupOutput })
  async group(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
    @Query() query: Body,
  ) {
    return this.tripClosingService.group(
      req.user.id,
      id,
      key,
      validate(ClosingQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Put('trips/:id/wallets/:accountId/leftover-kept')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: ClosingViewOutput })
  async keep(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() query: Body,
  ) {
    return this.tripClosingService.setLeftoverKept(
      req.user.id,
      id,
      accountId,
      true,
      validate(ClosingQuerySchema, query).today,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Put('closing-preferences')
  async setPreference(@Request() req: Req, @Body() body: Body) {
    await this.tripClosingService.setPreference(
      req.user.id,
      validate(PreferenceBodySchema, body).iofBp,
    );

    return { iofBp: validate(PreferenceBodySchema, body).iofBp };
  }
}

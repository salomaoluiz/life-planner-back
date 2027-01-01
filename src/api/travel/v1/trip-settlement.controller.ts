import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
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
  CreateSettlementBodySchema,
  LinkCandidatesQuerySchema,
  SettlementCandidatesOutput,
  SettlementItemOutput,
  SettlementsOutput,
  SettlementsQuerySchema,
  SettlementsWaivedOutput,
  UpdateSettlementBodySchema,
  WaiveBodySchema,
} from '@api/travel/v1/dto/settlement.dto';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { weatherLanguageOf } from '@api/travel/v1/weather-language';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 160: settlements between the split groups of a trip. Every write records one `TRIP_SETTLEMENT` entry that
// includes the finance row the settlement writes (the recorder runs the handler in one transaction).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripSettlementController {
  constructor(private readonly tripSettlementService: TripSettlementService) {}

  @Get('trips/:id/settlements/link-candidates')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SettlementCandidatesOutput })
  async candidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.tripSettlementService.candidates(
      req.user.id,
      id,
      validate(LinkCandidatesQuerySchema, query),
    );
  }

  @Post('trips/:id/settlements')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_SETTLEMENT,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: SettlementItemOutput })
  async create(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Headers('accept-language') language?: string,
  ) {
    const created = await this.tripSettlementService.create(
      req.user.id,
      id,
      validate(CreateSettlementBodySchema, body),
      weatherLanguageOf(language),
    );

    return { item: created.items[0], split: created.split };
  }

  @Delete('settlements/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_SETTLEMENT,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripSettlementService.delete(req.user.id, id);
  }

  @Get('trips/:id/settlements')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SettlementsOutput })
  async list(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.tripSettlementService.list(
      req.user.id,
      id,
      validate(SettlementsQuerySchema, query),
    );
  }

  @Patch('settlements/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_SETTLEMENT,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: SettlementItemOutput })
  async update(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Headers('accept-language') language?: string,
  ) {
    return this.tripSettlementService.update(
      req.user.id,
      id,
      validate(UpdateSettlementBodySchema, body),
      weatherLanguageOf(language),
    );
  }

  @Post('trips/:id/settlements/waive')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_SETTLEMENT,
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 201, type: SettlementsWaivedOutput })
  async waive(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripSettlementService.waive(req.user.id, id, validate(WaiveBodySchema, body).group);
  }
}

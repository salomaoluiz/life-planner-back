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
  GuestsOutput,
  GuestSuggestionsQuerySchema,
  ListQuerySchema,
  TodayQuerySchema,
  TripItemOutput,
  TripsOutput,
} from '@api/travel/v1/dto/trip.dto';
import { TripService } from '@api/travel/v1/trip.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 143: trips of a user or a family. `guest-suggestions` is its own static path, so it never meets `trips/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripController {
  constructor(private readonly tripService: TripService) {}

  @Post('trips')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: TripItemOutput })
  async create(@Request() req: Req, @Body() body: Body, @Query() query: Body) {
    return this.tripService.create(req.user.id, body, validate(TodayQuerySchema, query).today);
  }

  @Delete('trips/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripService.delete(req.user.id, id);
  }

  @Get('trips/:id')
  @ZodResponse({ status: 200, type: TripItemOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripService.get(req.user.id, id, validate(TodayQuerySchema, query).today);
  }

  @Get('guest-suggestions')
  @ZodResponse({ status: 200, type: GuestsOutput })
  async getGuestSuggestions(@Request() req: Req, @Query() query: Body) {
    const { ownerId, q } = validate(GuestSuggestionsQuerySchema, query);

    return this.tripService.getGuestSuggestions(req.user.id, ownerId, q);
  }

  @Get('trips')
  @ZodResponse({ status: 200, type: TripsOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.tripService.list(req.user.id, validate(ListQuerySchema, query));
  }

  @Patch('trips/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: TripItemOutput })
  async update(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripService.update(req.user.id, id, body, validate(TodayQuerySchema, query).today);
  }
}

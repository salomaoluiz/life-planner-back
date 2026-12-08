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
import { z } from 'zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  BookingCandidatesOutput,
  BookingCandidatesQuerySchema,
  BookingDetailOutput,
  BookingLinkedOutput,
  BookingLinksBodySchema,
  BookingsOutput,
  BookingsQuerySchema,
  BookingWriteOutput,
} from '@api/travel/v1/dto/booking.dto';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { TripGroupType } from '@finance/domain/entity/TripLink';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 151: bookings of a trip. `bookings/:bookingId` is a static prefix, so it never meets `trips/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripBookingController {
  constructor(private readonly tripBookingService: TripBookingService) {}

  @Post('trips/:id/bookings')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_BOOKING,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: BookingWriteOutput })
  async create(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripBookingService.create(req.user.id, id, body);
  }

  @Delete('bookings/:bookingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_BOOKING,
    idFrom: fromParam('bookingId'),
  })
  async delete(@Request() req: Req, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
    await this.tripBookingService.delete(req.user.id, bookingId);
  }

  @Get('bookings/:bookingId')
  @ZodResponse({ status: 200, type: BookingDetailOutput })
  async getOne(@Request() req: Req, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
    return this.tripBookingService.getOne(req.user.id, bookingId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('bookings/:bookingId/links')
  @RecordsActivity({
    action: ActivityAction.LINK,
    entityType: ActivityEntityType.TRIP_BOOKING,
    idFrom: fromParam('bookingId'),
  })
  @ZodResponse({ status: 200, type: BookingLinkedOutput })
  async link(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() body: Body,
  ) {
    return this.tripBookingService.link(
      req.user.id,
      bookingId,
      validate(BookingLinksBodySchema, body).items,
    );
  }

  @Get('bookings/:bookingId/link-candidates')
  @ZodResponse({ status: 200, type: BookingCandidatesOutput })
  async linkCandidates(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Query() query: Body,
  ) {
    return this.tripBookingService.candidates(
      req.user.id,
      bookingId,
      validate(BookingCandidatesQuerySchema, query),
    );
  }

  @Get('trips/:id/bookings')
  @ZodResponse({ status: 200, type: BookingsOutput })
  async list(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripBookingService.list(req.user.id, id, validate(BookingsQuerySchema, query));
  }

  @Delete('bookings/:bookingId/links/:groupType/:groupId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UNLINK,
    entityType: ActivityEntityType.TRIP_BOOKING,
    idFrom: fromParam('bookingId'),
  })
  async unlink(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('groupType') groupType: string,
    @Param('groupId') groupId: string,
  ) {
    await this.tripBookingService.unlink(
      req.user.id,
      bookingId,
      validate(z.enum(TripGroupType), groupType),
      groupId,
    );
  }

  @Patch('bookings/:bookingId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_BOOKING,
    idFrom: fromParam('bookingId'),
  })
  @ZodResponse({ status: 200, type: BookingWriteOutput })
  async update(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() body: Body,
  ) {
    return this.tripBookingService.update(req.user.id, bookingId, body);
  }
}

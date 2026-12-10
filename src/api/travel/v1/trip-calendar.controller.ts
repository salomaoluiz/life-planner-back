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
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import {
  BookingCalendarQuerySchema,
  CalendarDownloadQuerySchema,
  CalendarFeedOutput,
  CalendarFeedStateOutput,
  CreateCalendarFeedBodySchema,
  UpdateCalendarFeedBodySchema,
} from '@api/travel/v1/dto/calendar.dto';
import { contentDisposition } from '@api/travel/v1/trip-attachment.controller';
import { CalendarFile, TripCalendarService } from '@api/travel/v1/trip-calendar.service';
import { HttpResponse } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// A one-off file: `Cache-Control: private, no-store`, downloaded as an attachment.
function download(response: HttpResponse, file: CalendarFile): StreamableFile {
  response.set({
    'Cache-Control': 'private, no-store',
    'Content-Disposition': contentDisposition(
      'attachment',
      file.filename.replace(/\.ics$/, ''),
      'ics',
    ),
  });

  return new StreamableFile(Buffer.from(file.body), { type: 'text/calendar; charset=utf-8' });
}

// Spec 153: the caller's own calendar link and the one-off .ics files (JWT).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripCalendarController {
  constructor(private readonly tripCalendarService: TripCalendarService) {}

  @Get('bookings/:id/calendar.ics')
  async bookingFile(
    @Request() req: Req,
    @Res({ passthrough: true }) response: HttpResponse,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    const { locale } = validate(BookingCalendarQuerySchema, query);

    return download(response, await this.tripCalendarService.bookingFile(req.user.id, id, locale));
  }

  @Post('trips/:id/calendar-feed')
  @ZodResponse({ status: 201, type: CalendarFeedOutput })
  async create(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripCalendarService.create(
      req.user.id,
      id,
      validate(CreateCalendarFeedBodySchema, body ?? {}),
    );
  }

  @Delete('trips/:id/calendar-feed')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripCalendarService.remove(req.user.id, id);
  }

  @Get('trips/:id/calendar.ics')
  async file(
    @Request() req: Req,
    @Res({ passthrough: true }) response: HttpResponse,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    const parsed = validate(CalendarDownloadQuerySchema, query);

    return download(
      response,
      await this.tripCalendarService.download(req.user.id, id, {
        includeItinerary: parsed.itinerary,
        includeTrip: parsed.trip,
        locale: parsed.locale,
      }),
    );
  }

  @Get('trips/:id/calendar-feed')
  @ZodResponse({ status: 200, type: CalendarFeedStateOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.tripCalendarService.get(req.user.id, id);
  }

  @Patch('trips/:id/calendar-feed')
  @ZodResponse({ status: 200, type: CalendarFeedOutput })
  async patch(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripCalendarService.update(
      req.user.id,
      id,
      validate(UpdateCalendarFeedBodySchema, body ?? {}),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('trips/:id/calendar-feed/rotate')
  @ZodResponse({ status: 200, type: CalendarFeedOutput })
  async rotate(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.tripCalendarService.rotate(req.user.id, id);
  }
}

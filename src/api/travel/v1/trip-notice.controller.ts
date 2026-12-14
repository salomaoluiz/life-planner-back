import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Put, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { TripNoticesBodySchema, TripNoticesOutput } from '@api/travel/v1/dto/trip-notice.dto';
import { TripNoticeService } from '@api/travel/v1/trip-notice.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Req = JwtPayload & Request;

// Spec 157 section 7: a personal preference of the traveler, nothing is recorded in the activity history (FR 25).
@ApiBearerAuth('JWT')
@Controller({ path: 'travel', version: '1' })
export class TripNoticeController {
  constructor(private readonly tripNoticeService: TripNoticeService) {}

  @Get('trips/:id/notices')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: TripNoticesOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.tripNoticeService.get(req.user.id, id);
  }

  @Put('trips/:id/notices')
  @ZodResponse({ status: 200, type: TripNoticesOutput })
  async set(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.tripNoticeService.set(req.user.id, id, validate(TripNoticesBodySchema, body).muted);
  }
}

import {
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

import { HomeQuerySchema, TripHomeOutput } from '@api/travel/v1/dto/trip-home.dto';
import { TripHomeService } from '@api/travel/v1/trip-home.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Req = JwtPayload & Request;

// Spec 154: the trip card of the Home. `home` is a static path registered before `trips/:id` (TripController); money
// data, so never cached with `max-age`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripHomeController {
  constructor(private readonly tripHomeService: TripHomeService) {}

  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('trips/:id/home-dismissal')
  async dismiss(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripHomeService.dismiss(req.user.id, id, true);
  }

  @Get('home')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: TripHomeOutput })
  async get(@Request() req: Req, @Query() query: Record<string, unknown>) {
    return this.tripHomeService.get(req.user.id, validate(HomeQuerySchema, query));
  }

  @Delete('trips/:id/home-dismissal')
  @HttpCode(HttpStatus.NO_CONTENT)
  async restore(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripHomeService.dismiss(req.user.id, id, false);
  }
}

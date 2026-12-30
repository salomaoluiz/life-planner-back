import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import {
  NoticesOutput,
  NoticesTodayOutput,
  RoutineNoticeBodyApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 180: the routine notices (the mute and the modal) and the preview of today's pushes. Listed FIRST in the module so
// `routines/notices/today` and `routines/:id/notices` are never read as `routines/:id`. The mute writes no activity entry.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineNoticeController {
  constructor(private readonly routineService: RoutineService) {}

  @Get(':id/notices')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: NoticesOutput })
  async notices(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.routineService.notices(req.user.id, id);
  }

  @HttpCode(HttpStatus.OK)
  @Put(':id/notices')
  @ZodResponse({ status: 200, type: NoticesOutput })
  async setMuted(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.routineService.setNotices(
      req.user.id,
      id,
      validate(RoutineNoticeBodyApiSchema, body),
    );
  }

  @Get('notices/today')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: NoticesTodayOutput })
  async today(@Request() req: Req) {
    return this.routineService.noticesToday(req.user.id);
  }
}

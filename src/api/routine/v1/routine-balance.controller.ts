import { Controller, Get, Header, Query, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { BalanceOutput, BalanceQueryApiSchema } from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Query = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 176: the weekly load of a family. Listed first in the module so `routines/balance` is never read as `routines/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineBalanceController {
  constructor(private readonly routineService: RoutineService) {}

  @Get('balance')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: BalanceOutput })
  async balance(@Request() req: Req, @Query() query: Query) {
    return this.routineService.balance(req.user.id, validate(BalanceQueryApiSchema, query));
  }
}

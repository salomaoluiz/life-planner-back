import { Controller, Get, Query, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { FxRateOutput, FxRateQuerySchema } from '@api/finance/v1/dto/fx-rate.dto';
import { resolveToday, TodayQuerySchema } from '@api/finance/v1/finance-query';
import { FxRateService } from '@api/finance/v1/fx-rate.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 145 FR 12: the rate "1 <currency> in R$" of a day, for the local-currency entry of a trip expense.
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/fx-rates',
  version: '1',
})
export class FxRateController {
  constructor(private readonly fxRateService: FxRateService) {}

  @Get()
  @ZodResponse({ status: 200, type: FxRateOutput })
  async find(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { currency, date } = validate(FxRateQuerySchema, query);

    const { today } = validate(TodayQuerySchema, query);

    return this.fxRateService.find(req.user.id, currency, date, resolveToday(today));
  }
}

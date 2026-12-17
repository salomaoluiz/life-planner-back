import { Body, Controller, Get, Put, Query, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import {
  ReinvestmentSettingsBodyType,
  ReinvestmentSettingsOutput,
  ReinvestmentSettingsQuerySchema,
  SetReinvestmentSettingsBodySchema,
} from '@api/investment/v1/dto/reinvestment.dto';
import { ReinvestmentSettingsService } from '@api/investment/v1/reinvestment-settings.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 165 section 7: monthly reinvestment settings of one owner (GET previews this month, PUT recalculates it when
// turned on). No activity entry: the spec lists none for settings.
@ApiBearerAuth('JWT')
@Controller({ path: 'investments/reinvestment-settings', version: '1' })
export class ReinvestmentSettingsController {
  constructor(private readonly reinvestmentSettingsService: ReinvestmentSettingsService) {}

  @Get()
  @ZodResponse({ status: 200, type: ReinvestmentSettingsOutput })
  async get(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId } = validate(ReinvestmentSettingsQuerySchema, query);

    return this.reinvestmentSettingsService.get(req.user.id, ownerId);
  }

  @Put()
  @ZodResponse({ status: 200, type: ReinvestmentSettingsOutput })
  async set(
    @Request() req: JwtPayload & Request,
    @Query() query: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
  ) {
    const { ownerId } = validate(ReinvestmentSettingsQuerySchema, query);
    const input: ReinvestmentSettingsBodyType = validate(SetReinvestmentSettingsBodySchema, body);

    return this.reinvestmentSettingsService.set(req.user.id, ownerId, input);
  }
}

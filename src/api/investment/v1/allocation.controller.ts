import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { AllocationService } from '@api/investment/v1/allocation.service';
import {
  AllocationOutput,
  AllocationQuerySchema,
  ContributionOutput,
  SetAllocationTargetsBodySchema,
  SetContributionSettingsBodySchema,
  SettingsOutput,
  SimulateContributionBodySchema,
} from '@api/investment/v1/dto/allocation.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 139: targets by class, simulator settings and the "Where to invest" recommendation of one owner.
@ApiBearerAuth('JWT')
@Controller({
  path: 'investments/allocation',
  version: '1',
})
export class AllocationController {
  constructor(private readonly allocationService: AllocationService) {}

  @Get()
  @ZodResponse({ status: 200, type: AllocationOutput })
  async get(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    return this.allocationService.get(req.user.id, validate(AllocationQuerySchema, query));
  }

  @Put('settings')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ALLOCATION_SETTINGS,
    idFrom: (context) => (context.body as { ownerId?: string }).ownerId,
  })
  @ZodResponse({ status: 200, type: SettingsOutput })
  async setSettings(@Request() req: JwtPayload & Request, @Body() body: Record<string, unknown>) {
    return this.allocationService.setSettings(
      req.user.id,
      validate(SetContributionSettingsBodySchema, body),
    );
  }

  @Put('targets')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ALLOCATION_TARGETS,
    idFrom: (context) => (context.body as { ownerId?: string }).ownerId,
  })
  @ZodResponse({ status: 200, type: AllocationOutput })
  async setTargets(@Request() req: JwtPayload & Request, @Body() body: Record<string, unknown>) {
    return this.allocationService.setTargets(
      req.user.id,
      validate(SetAllocationTargetsBodySchema, body),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('simulate')
  @ZodResponse({ status: 200, type: ContributionOutput })
  async simulate(@Request() req: JwtPayload & Request, @Body() body: Record<string, unknown>) {
    return this.allocationService.simulate(
      req.user.id,
      validate(SimulateContributionBodySchema, body),
    );
  }
}

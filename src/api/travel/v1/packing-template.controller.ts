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
  PackingTemplateReadOutput,
  PackingTemplatesOutput,
  PackingTemplatesQuerySchema,
  PackingTemplateWriteOutput,
} from '@api/travel/v1/dto/packing.dto';
import { PackingService } from '@api/travel/v1/packing.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 156: the owner packing templates (the app preset comes with the list).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel/packing-templates',
  version: '1',
})
export class PackingTemplateController {
  constructor(private readonly packingService: PackingService) {}

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PACKING_TEMPLATE,
    idFrom: fromResponse('template.id'),
  })
  @ZodResponse({ status: 201, type: PackingTemplateWriteOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.packingService.createTemplate(req.user.id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_PACKING_TEMPLATE,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.packingService.deleteTemplate(req.user.id, id);
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: PackingTemplateReadOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.packingService.getTemplate(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: PackingTemplatesOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.packingService.listTemplates(
      req.user.id,
      validate(PackingTemplatesQuerySchema, query).locale,
    );
  }

  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PACKING_TEMPLATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: PackingTemplateWriteOutput })
  async update(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.packingService.updateTemplate(req.user.id, id, body);
  }
}

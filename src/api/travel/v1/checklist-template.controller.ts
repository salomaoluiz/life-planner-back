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
import { ChecklistService } from '@api/travel/v1/checklist.service';
import {
  ChecklistTemplateReadOutput,
  ChecklistTemplatesOutput,
  ChecklistTemplateWriteOutput,
  TemplatesQuerySchema,
} from '@api/travel/v1/dto/checklist.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 155: the owner's checklist templates (the app presets come with the list).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel/checklist-templates',
  version: '1',
})
export class ChecklistTemplateController {
  constructor(private readonly checklistService: ChecklistService) {}

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_TEMPLATE,
    idFrom: fromResponse('template.id'),
  })
  @ZodResponse({ status: 201, type: ChecklistTemplateWriteOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.checklistService.createTemplate(req.user.id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_TEMPLATE,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.checklistService.deleteTemplate(req.user.id, id);
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: ChecklistTemplateReadOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.checklistService.getTemplate(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: ChecklistTemplatesOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.checklistService.listTemplates(
      req.user.id,
      validate(TemplatesQuerySchema, query).locale,
    );
  }

  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_TEMPLATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: ChecklistTemplateWriteOutput })
  async update(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.checklistService.updateTemplate(req.user.id, id, body);
  }
}

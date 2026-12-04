import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import { AnalysisService } from '@api/investment/v1/analysis.service';
import {
  AnalysisOutput,
  AssetGroupsOutput,
  FormOutput,
  GroupOutput,
  GroupsOutput,
  GroupsQuerySchema,
  HistoryOutput,
  HistoryQuerySchema,
  TemplateOutput,
  TemplateQuerySchema,
  UpdatedGroupOutput,
} from '@api/investment/v1/dto/analysis.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 142: the Fundamental matrix. `template`, `copy` and `order` are static segments, registered before `:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'investments',
  version: '1',
})
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('analysis-groups/copy')
  @ZodResponse({ status: 201, type: GroupsOutput })
  async copy(@Request() req: Req, @Body() body: Body) {
    return this.analysisService.copy(req.user.id, body);
  }

  @Post('analysis-groups')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.INVESTMENT_ANALYSIS_GROUP,
    idFrom: fromResponse('id'),
  })
  @ZodResponse({ status: 201, type: GroupOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.analysisService.create(req.user.id, body);
  }

  @Get('assets/:id/analysis')
  @ZodResponse({ status: 200, type: AnalysisOutput })
  async getAnalysis(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.analysisService.getAnalysis(req.user.id, id);
  }

  @Get('assets/:id/analysis/form')
  @ZodResponse({ status: 200, type: FormOutput })
  async getForm(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.analysisService.getForm(req.user.id, id);
  }

  @Get('analysis-groups')
  @ZodResponse({ status: 200, type: GroupsOutput })
  async getGroups(@Request() req: Req, @Query() query: Body) {
    const { includeArchived, ownerId } = validate(GroupsQuerySchema, query);

    return this.analysisService.getGroups(req.user.id, ownerId, includeArchived);
  }

  @Get('assets/:id/analysis/history')
  @ZodResponse({ status: 200, type: HistoryOutput })
  async getHistory(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.analysisService.getHistory(req.user.id, id, validate(HistoryQuerySchema, query));
  }

  @Get('analysis-groups/template')
  @ZodResponse({ status: 200, type: TemplateOutput })
  async getTemplate(@Query() query: Body) {
    return this.analysisService.getTemplate(validate(TemplateQuerySchema, query).locale);
  }

  @Post('analysis-groups/template')
  @ZodResponse({ status: 201, type: GroupsOutput })
  async importTemplate(@Request() req: Req, @Body() body: Body) {
    return this.analysisService.importTemplate(req.user.id, body);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('analysis-groups/order')
  async reorder(@Request() req: Req, @Body() body: Body) {
    await this.analysisService.reorder(req.user.id, body);
  }

  @Put('assets/:id/analysis-groups')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.INVESTMENT_ASSET_ANALYSIS_GROUPS,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: AssetGroupsOutput })
  async setAssetGroups(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.analysisService.setAssetGroups(req.user.id, id, body);
  }

  @Patch('analysis-groups/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.INVESTMENT_ANALYSIS_GROUP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: UpdatedGroupOutput })
  async update(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.analysisService.update(req.user.id, id, body);
  }
}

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
import { ApiBearerAuth, ApiNoContentResponse } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { z } from 'zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromResponse } from '@api/activity/descriptors';
import {
  AdjustFinancingBalanceApiSchema,
  AdjustFinancingBalanceBody,
  AmortizeFinancingApiSchema,
  AmortizeFinancingBody,
  ChangeFinancingTermApiSchema,
  ChangeFinancingTermBody,
  CreateFinancingApiSchema,
  CreateFinancingBody,
  FinancingAmortizationOutput,
  FinancingDetailOutput,
  FinancingDetailResponseOutput,
  FinancingHistoryOutput,
  FinancingListOutput,
  FinancingPreviewOutput,
  FinancingSimulationOutput,
  PreviewFinancingApiSchema,
  PreviewFinancingBody,
  SimulateFinancingApiSchema,
  SimulateFinancingBody,
  UpdateFinancingApiSchema,
  UpdateFinancingBody,
} from '@api/finance/v1/dto/financing.dto';
import { FinanceEtag } from '@api/finance/v1/finance-etag';
import { OwnerIdQuerySchema, toOwnerIds } from '@api/finance/v1/finance-query';
import { FinancingService, resolveFinancingContext } from '@api/finance/v1/financing.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

const ContextQuerySchema = z.object({
  locale: z.enum(['en-US', 'pt-BR']).optional(),
  today: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
const ListQuerySchema = ContextQuerySchema.extend({
  ownerId: OwnerIdQuerySchema,
  status: z.enum(['ACTIVE', 'PAID_OFF']).optional(),
});
const HistoryQuerySchema = ContextQuerySchema.extend({ cursor: z.string().optional() });

// Spec 167 §7: financings (SAC). Reads carry the finance ETag; every write bumps it through the database triggers.
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/financings',
  version: '1',
})
@FinanceEtag()
export class FinancingController {
  constructor(private readonly financingService: FinancingService) {}

  @HttpCode(HttpStatus.OK)
  @Post(':id/balance-adjustments')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.FINANCING })
  @ZodResponse({ status: 200, type: FinancingDetailOutput })
  async adjustBalance(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AdjustFinancingBalanceBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.adjustBalance(
      req.user.id,
      id,
      validate(AdjustFinancingBalanceApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/amortizations')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRANSACTION,
    idFrom: fromResponse('transactionId'),
  })
  @ZodResponse({ status: 200, type: FinancingAmortizationOutput })
  async amortize(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AmortizeFinancingBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.amortize(
      req.user.id,
      id,
      validate(AmortizeFinancingApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/term')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.FINANCING })
  @ZodResponse({ status: 200, type: FinancingDetailOutput })
  async changeTerm(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeFinancingTermBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.changeTerm(
      req.user.id,
      id,
      validate(ChangeFinancingTermApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.FINANCING,
    idFrom: fromResponse('id'),
  })
  @ZodResponse({ status: 201, type: FinancingDetailOutput })
  async create(
    @Request() req: JwtPayload & Request,
    @Body() body: CreateFinancingBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.create(
      req.user.id,
      validate(CreateFinancingApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @ApiNoContentResponse()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({ action: ActivityAction.DELETE, entityType: ActivityEntityType.FINANCING })
  async delete(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    await this.financingService.delete(
      req.user.id,
      id,
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @Delete(':id/events/:eventId')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.FINANCING })
  @ZodResponse({ status: 200, type: FinancingDetailOutput })
  async deleteEvent(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.deleteEvent(
      req.user.id,
      id,
      eventId,
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @Get()
  @ZodResponse({ status: 200, type: FinancingListOutput })
  async findAll(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId, status, ...context } = validate(ListQuerySchema, query);

    return this.financingService.findAll(
      req.user.id,
      { ownerIds: toOwnerIds(ownerId), status },
      resolveFinancingContext(context),
    );
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: FinancingDetailResponseOutput })
  async findById(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.findById(
      req.user.id,
      id,
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @Get(':id/history')
  @ZodResponse({ status: 200, type: FinancingHistoryOutput })
  async history(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { cursor, ...context } = validate(HistoryQuerySchema, query);

    return this.financingService.history(req.user.id, id, cursor, resolveFinancingContext(context));
  }

  @HttpCode(HttpStatus.OK)
  @Post('preview')
  @ZodResponse({ status: 200, type: FinancingPreviewOutput })
  async preview(
    @Request() req: JwtPayload & Request,
    @Body() body: PreviewFinancingBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.preview(
      req.user.id,
      validate(PreviewFinancingApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/simulate')
  @ZodResponse({ status: 200, type: FinancingSimulationOutput })
  async simulate(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SimulateFinancingBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.simulate(
      req.user.id,
      id,
      validate(SimulateFinancingApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }

  @Patch(':id')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.FINANCING })
  @ZodResponse({ status: 200, type: FinancingDetailOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateFinancingBody,
    @Query() query: Record<string, unknown>,
  ) {
    return this.financingService.update(
      req.user.id,
      id,
      validate(UpdateFinancingApiSchema, body),
      resolveFinancingContext(validate(ContextQuerySchema, query)),
    );
  }
}

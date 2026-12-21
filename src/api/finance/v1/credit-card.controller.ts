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
import { CreditCardService } from '@api/finance/v1/credit-card.service';
import {
  CreateCreditCardApiSchema,
  CreateCreditCardBody,
  CreditCardOutput,
  CreditCardsOverviewOutput,
  UpdateCreditCardApiSchema,
  UpdateCreditCardBody,
} from '@api/finance/v1/dto/credit-card.dto';
import { FinanceEtag } from '@api/finance/v1/finance-etag';
import {
  OwnerIdQuerySchema,
  TodayQuerySchema,
  toIncludeInbox,
  toOwnerIds,
} from '@api/finance/v1/finance-query';
import { AccountStatus } from '@finance/domain/enum';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

const ListCreditCardsQuerySchema = z.object({
  ownerId: OwnerIdQuerySchema,
  status: z.enum(AccountStatus).optional(),
});
const OverviewQuerySchema = z
  .object({ ownerId: OwnerIdQuerySchema })
  .extend(TodayQuerySchema.shape);

@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/credit-cards',
  version: '1',
})
@FinanceEtag()
export class CreditCardController {
  constructor(private readonly creditCardService: CreditCardService) {}

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.CREDIT_CARD,
    idFrom: fromResponse('id'),
  })
  @ZodResponse({ status: 201, type: CreditCardOutput })
  async create(@Request() req: JwtPayload & Request, @Body() body: CreateCreditCardBody) {
    const input = validate(CreateCreditCardApiSchema, body);

    return this.creditCardService.create(req.user.id, input);
  }

  @ApiNoContentResponse()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.CREDIT_CARD,
  })
  async delete(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    await this.creditCardService.delete(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: [CreditCardOutput] })
  async findAll(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId, status } = validate(ListCreditCardsQuerySchema, query);

    return this.creditCardService.findAll(req.user.id, toOwnerIds(ownerId), status);
  }

  // Named so it sorts before `findOne` (lint keeps methods alphabetical): Nest registers routes in method order, and `overview` must not match `:id`.
  @Get('overview')
  @ZodResponse({ status: 200, type: CreditCardsOverviewOutput })
  async findAllOverview(
    @Request() req: JwtPayload & Request,
    @Query() query: Record<string, unknown>,
  ) {
    const { includeInbox, ownerId, today } = validate(OverviewQuerySchema, query);

    return this.creditCardService.findOverview(
      req.user.id,
      toOwnerIds(ownerId),
      today,
      toIncludeInbox(includeInbox),
    );
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: CreditCardOutput })
  async findOne(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.creditCardService.findOne(req.user.id, id);
  }

  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.CREDIT_CARD,
  })
  @ZodResponse({ status: 200, type: CreditCardOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCreditCardBody,
  ) {
    const input = validate(UpdateCreditCardApiSchema, body);

    return this.creditCardService.update(req.user.id, id, input);
  }
}

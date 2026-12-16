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

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromResponse, seriesGroup } from '@api/activity/descriptors';
import { CalendarDateApiSchema, CurrencyApiSchema } from '@api/finance/v1/dto/finance-fields';
import {
  ConfirmAmountApiSchema,
  ConfirmAmountBody,
  ConfirmAmountsApiSchema,
  ConfirmAmountsBody,
  ConfirmAmountsOutput,
  ConfirmTransactionApiSchema,
  ConfirmTransactionBody,
  CreateTransactionApiSchema,
  CreateTransactionBody,
  TransactionPageOutput,
  TransactionWithLookupsOutput,
  UpdateTransactionApiSchema,
  UpdateTransactionBody,
} from '@api/finance/v1/dto/transaction.dto';
import { FinanceEtag } from '@api/finance/v1/finance-etag';
import {
  OwnerIdQuerySchema,
  TodayQuerySchema,
  toOwnerIds,
  toTransactionFilter,
  TransactionFilterQueryFields,
  withPeriodRules,
} from '@api/finance/v1/finance-query';
import { TransactionService } from '@api/finance/v1/transaction.service';
import { InvoiceMonthSchema } from '@finance/application/dto/FinanceCommon';
import { InstallmentEditScope, TransactionSource } from '@finance/domain/enum';
import { DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import {
  decodeTransactionCursor,
  TRANSACTION_PAGE_DEFAULT_LIMIT,
  TRANSACTION_PAGE_MAX_LIMIT,
} from '@finance/domain/service/TransactionCursor';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 078: the list needs a period (`from` + `to`), or a card invoice month, and comes in keyset pages.
const ListTransactionsQuerySchema = withPeriodRules(
  z.object({
    ...TransactionFilterQueryFields,
    // Spec 103: rows of this currency only (default BRL).
    currency: CurrencyApiSchema.optional(),
    cursor: z
      .string()
      .refine((value) => decodeTransactionCursor(value) !== undefined, {
        message: 'cursor is not valid',
      })
      .optional(),
    invoiceMonth: InvoiceMonthSchema.optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(TRANSACTION_PAGE_MAX_LIMIT)
      .default(TRANSACTION_PAGE_DEFAULT_LIMIT),
    ownerId: OwnerIdQuerySchema,
    source: z.enum(TransactionSource).optional(),
    today: CalendarDateApiSchema.optional(),
  }),
).refine(
  (value) =>
    (value.from !== undefined && value.to !== undefined) ||
    (value.source === TransactionSource.CARD && value.invoiceMonth !== undefined),
  { message: 'from and to are required (or source CARD with invoiceMonth)' },
);

// `scope` is required (ONLY_THIS) to delete one occurrence of a recurring series (spec 034 FR 29).
const DeleteTransactionQuerySchema = z.object({ scope: z.enum(InstallmentEditScope).optional() });

@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/transactions',
  version: '1',
})
@FinanceEtag()
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  // Spec 163 FR 11: the estimates of one invoice at once; one finance group entry in the history (FR 25).
  @HttpCode(HttpStatus.OK)
  @Post(':id/confirm')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.TRANSACTION })
  @ZodResponse({ status: 200, type: TransactionWithLookupsOutput })
  async confirm(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmTransactionBody,
    @Query() query: Record<string, unknown>,
  ) {
    const input = validate(ConfirmTransactionApiSchema, body);
    const { today } = validate(TodayQuerySchema, query);

    return this.transactionService.confirm(req.user.id, id, input, today);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/confirm-amount')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.TRANSACTION })
  @ZodResponse({ status: 200, type: TransactionWithLookupsOutput })
  async confirmAmount(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmAmountBody,
    @Query() query: Record<string, unknown>,
  ) {
    const input = validate(ConfirmAmountApiSchema, body);
    const { today } = validate(TodayQuerySchema, query);

    return this.transactionService.confirmAmount(req.user.id, id, input, today);
  }

  @HttpCode(HttpStatus.OK)
  @Post('confirm-amounts')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRANSACTION,
    group: (context) => ({
      id: ((context.body as { items?: { id: string }[] } | undefined)?.items ?? [])
        .map((item) => item.id)
        .join(','),
      kind: ActivityGroupKind.TRANSACTION_IDS,
    }),
  })
  @ZodResponse({ status: 200, type: ConfirmAmountsOutput })
  async confirmAmounts(@Request() req: JwtPayload & Request, @Body() body: ConfirmAmountsBody) {
    const input = validate(ConfirmAmountsApiSchema, body);

    return this.transactionService.confirmAmounts(req.user.id, input);
  }

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRANSACTION,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: TransactionWithLookupsOutput })
  async create(
    @Request() req: JwtPayload & Request,
    @Body() body: CreateTransactionBody,
    @Query() query: Record<string, unknown>,
  ) {
    const input = validate(CreateTransactionApiSchema, body);
    const { today } = validate(TodayQuerySchema, query);

    return this.transactionService.create(req.user.id, input, today);
  }

  @ApiNoContentResponse()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRANSACTION,
    group: seriesGroup,
  })
  async delete(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { scope } = validate(DeleteTransactionQuerySchema, query);

    await this.transactionService.delete(req.user.id, id, scope);
  }

  @Get()
  @ZodResponse({ status: 200, type: TransactionPageOutput })
  async findAll(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { currency, cursor, invoiceMonth, limit, ownerId, source, today, ...filterQuery } =
      validate(ListTransactionsQuerySchema, query);

    return this.transactionService.findAll(
      req.user.id,
      toOwnerIds(ownerId),
      {
        cursor,
        filter: { ...toTransactionFilter(filterQuery), currency: currency ?? DEFAULT_CURRENCY },
        invoiceMonth,
        limit,
        source,
      },
      today,
    );
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: TransactionWithLookupsOutput })
  async findById(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(TodayQuerySchema, query);

    return this.transactionService.findById(req.user.id, id, today);
  }

  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRANSACTION,
    group: seriesGroup,
  })
  @ZodResponse({ status: 200, type: TransactionWithLookupsOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionBody,
    @Query() query: Record<string, unknown>,
  ) {
    const input = validate(UpdateTransactionApiSchema, body);
    const { today } = validate(TodayQuerySchema, query);

    return this.transactionService.update(req.user.id, id, input, today);
  }
}

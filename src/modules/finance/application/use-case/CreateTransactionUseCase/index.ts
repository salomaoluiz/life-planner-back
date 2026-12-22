import {
  BadRequestException,
  ForbiddenException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import {
  CreateTransactionInput,
  CreateTransactionSchema,
} from '@finance/application/dto/CreateTransaction';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { resolveTripLink } from '@finance/application/service/TripLinkGuard';
import {
  CardInvoiceData,
  ComputeCardInvoicesUseCase,
} from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { FinanceInboxSource, TransactionType } from '@finance/domain/enum';
import { IFinanceInboxRepository, IFinanceTransactionRepository } from '@finance/domain/repository';
import {
  invoiceMonthOf,
  isOverLimit,
  isPurchaseInvoiceAllowed,
} from '@finance/domain/service/InvoiceCalculator';
import {
  computeValue,
  isValidFxRate,
  LocalAmount as LocalAmountInput,
} from '@finance/domain/service/LocalAmount';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const PROJECTED_ONLY_CARD_EXPENSES = 'Projected is only for card expenses';

function unprocessable(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}

// `overLimit` is true only for a card purchase that leaves the card above its limit (spec 029 FR 11): the write still succeeds.
export interface TransactionWithLimit {
  // Spec 083: the card's invoices computed for `overLimit`, reused by the caller (card rows only).
  invoiceData?: CardInvoiceData[];
  overLimit: boolean;
  transaction: TransactionEntity;
}

export class CreateTransactionUseCase implements UseCaseWithParams<
  CreateTransactionInput,
  TransactionWithLimit
> {
  constructor(
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: CreateTransactionInput): Promise<TransactionWithLimit> {
    const input = validate(CreateTransactionSchema, params);

    if (!hasOwnerAccess(input.accessibleOwners, { owner: input.owner, ownerId: input.ownerId })) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, { owner: input.owner, ownerId: input.ownerId });

    if (input.creditCardId !== undefined && input.paid !== undefined) {
      throw new UnprocessableEntityException('Card purchases follow their invoice');
    }

    // Spec 165 FR 6: recording an inbox item requires reading it (404 otherwise) and a writable owner.
    if (input.inboxItemId !== undefined) {
      const item = await this.inboxRepository.findInboxItemById(input.inboxItemId);

      if (
        !item ||
        !hasOwnerAccess(input.accessibleOwners, { owner: item.owner, ownerId: item.ownerId })
      ) {
        throw new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, item);

      // Spec 168: a GOAL item is recorded by a transfer or a BUY, never by a plain transaction.
      if (item.source === FinanceInboxSource.GOAL) {
        throw new UnprocessableEntityException({
          code: 'INBOX_ITEM_KIND_MISMATCH',
          message: 'A goal item is recorded by a transfer or an investment operation',
          statusCode: 422,
        });
      }
    }

    const { account, card } = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      accountId: input.accountId,
      blockArchivedAccount: true,
      blockArchivedCategory: true,
      categoryId: input.categoryId,
      creditCardId: input.creditCardId,
      currency: input.currency,
      owner: input.owner,
      ownerId: input.ownerId,
      type: input.type,
    });

    if (input.projected === true && (!card || input.type !== TransactionType.EXPENSE)) {
      throw new UnprocessableEntityException(PROJECTED_ONLY_CARD_EXPENSES);
    }

    if (input.invoiceMonth !== undefined) {
      // Spec 095 FR 1, 3: only a card purchase, and only the previous, computed or next invoice of its date.
      // A paid month is refused by the datasource under the card lock (`Invoice is paid`), with no extra query.
      if (!card || !isPurchaseInvoiceAllowed(input.date, card.closingDay, input.invoiceMonth)) {
        throw new UnprocessableEntityException('Invoice is not available for this date');
      }
    }

    const sourceCurrency = (card ?? (account as AccountEntity)).currency;

    if (input.local) {
      this.assertLocalAmount(input, sourceCurrency);
    }

    const transaction = await this.transactionRepository.createTransaction({
      accountId: input.accountId,
      categoryId: input.categoryId,
      creditCardId: input.creditCardId,
      currency: sourceCurrency,
      date: input.date,
      description: input.description,
      financingId: input.financingId,
      inboxItemId: input.inboxItemId,
      invoiceMonth: card
        ? (input.invoiceMonth ?? invoiceMonthOf(input.date, card.closingDay))
        : undefined,
      local: input.local,
      notes: input.notes,
      owner: input.owner,
      ownerId: input.ownerId,
      projected: input.projected,
      // Account rows start paid when dated up to today (ISO dates compare as strings).
      paid: input.accountId === undefined ? undefined : (input.paid ?? input.date <= input.today),
      recordedBy: input.inboxItemId === undefined ? undefined : input.recordedBy,
      tags: input.tags,
      tripBookingId: input.trip?.bookingId,
      tripId: resolveTripLink(input.trip, input.accessibleOwners, [
        { owner: input.owner, ownerId: input.ownerId },
      ]),
      type: input.type,
      value: input.value,
    });

    if (!card) {
      return { overLimit: false, transaction };
    }

    const invoiceData = await this.computeCardInvoicesUseCase.execute({
      cards: [card],
      today: input.today,
    });

    return {
      invoiceData,
      overLimit: isOverLimit(invoiceData[0].invoices, card.limit),
      transaction,
    };
  }

  // Spec 145 rules 11 and 13: only a trip row on a BRL source, typed in the trip currency, value = amount × rate.
  private assertLocalAmount(
    input: ReturnType<typeof CreateTransactionSchema.parse>,
    sourceCurrency: string,
  ): void {
    const local = input.local as LocalAmountInput;

    if (!input.trip) {
      throw unprocessable('LOCAL_CURRENCY_REQUIRES_TRIP', 'Local currency needs a trip');
    }
    if (sourceCurrency !== 'BRL') {
      throw unprocessable(
        'LOCAL_CURRENCY_SOURCE_NOT_BRL',
        'Local currency needs a BRL account or card',
      );
    }
    if (local.originalCurrency === 'BRL' || local.originalCurrency !== input.trip.currency) {
      throw unprocessable(
        'LOCAL_CURRENCY_NOT_TRIP_CURRENCY',
        'The original currency must be the trip currency',
      );
    }
    if (
      (input.type !== TransactionType.EXPENSE && input.type !== TransactionType.INCOME) ||
      input.projected === true
    ) {
      throw unprocessable(
        'LOCAL_CURRENCY_NOT_ALLOWED',
        'Local currency is only for expenses and incomes',
      );
    }
    if (!isValidFxRate(local.fxRate)) {
      throw new BadRequestException('Invalid rate');
    }
    if (computeValue(local.originalAmount, local.fxRate, local.originalCurrency) !== input.value) {
      throw unprocessable('LOCAL_AMOUNT_MISMATCH', 'The value does not match amount × rate');
    }
  }
}

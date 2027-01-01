import {
  BadRequestException,
  ForbiddenException,
  Inject,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';

import {
  UpdateTransactionInput,
  UpdateTransactionSchema,
} from '@finance/application/dto/UpdateTransaction';
import { assertNotManaged } from '@finance/application/service/ManagedSeries';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { TransactionWithLimit } from '@finance/application/use-case/CreateTransactionUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  EXTERNALLY_LOCKED_CODE,
  EXTERNALLY_LOCKED_MESSAGE,
  INVESTMENT_KEYS,
  INVESTMENT_ROW_USE_OPERATION,
  SPLIT_ROW_USE_SPLIT,
  TRANSACTION_FROM_STOCK_PURCHASE,
  TRANSFER_KEYS,
  TRANSFER_ROW_USE_TRANSFER,
} from '@finance/domain/entity/SystemCategory';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { InstallmentEditScope, SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import {
  IFinanceInstallmentPlanRepository,
  IFinanceRecurrenceRepository,
  IFinanceTransactionRepository,
  TransactionScalars,
} from '@finance/domain/repository';
import {
  addInvoiceMonths,
  invoiceMonthOf,
  isOverLimit,
  isPurchaseInvoiceAllowed,
  monthsBetween,
} from '@finance/domain/service/InvoiceCalculator';
import { computeValue, isValidFxRate } from '@finance/domain/service/LocalAmount';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const CARD_FOLLOWS_INVOICE = 'Card purchases follow their invoice';

type ParsedUpdateInput = ReturnType<typeof UpdateTransactionSchema.parse>;

export class UpdateTransactionUseCase implements UseCaseWithParams<
  UpdateTransactionInput,
  TransactionWithLimit
> {
  constructor(
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceInstallmentPlanRepository')
    private readonly installmentPlanRepository: IFinanceInstallmentPlanRepository,
    // Spec 188: names a managed series in the scope refusal.
    @Optional()
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository | undefined,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: UpdateTransactionInput): Promise<TransactionWithLimit> {
    const parsed = validate(UpdateTransactionSchema, params);

    const transaction = await this.transactionRepository.findTransactionScalarsById(parsed.id);

    if (!transaction || !hasOwnerAccess(parsed.accessibleOwners, transaction)) {
      throw new NotFoundException();
    }

    // Fix 5: an owner equal to the stored one is not a change (the app sends it when paying).
    const input = withoutSameOwner(parsed, transaction);

    ensureOwnerWritable(input.accessibleOwners, transaction);

    // Spec 107 FR 16: a row managed by another module changes only through it.
    if (transaction.externalLock !== null) {
      throw new UnprocessableEntityException({
        code: EXTERNALLY_LOCKED_CODE,
        message: EXTERNALLY_LOCKED_MESSAGE,
      });
    }

    // Spec 145 rule 19: an estimated row keeps `value` = amount × rate until it is confirmed.
    if (transaction.amountEstimated && input.value !== undefined) {
      throw new UnprocessableEntityException({
        code: 'USE_CONFIRM_AMOUNT',
        message: 'Confirm the real amount instead of editing the value',
        statusCode: 422,
      });
    }

    let recomputed:
      | { local: { fxRate?: string; originalAmount?: number }; value: number }
      | undefined;

    if (input.local !== undefined) {
      if (!transaction.amountEstimated || transaction.local === null) {
        throw new UnprocessableEntityException({
          code: 'NOT_ESTIMATED',
          message: 'Only an estimated row has a local amount to edit',
          statusCode: 422,
        });
      }
      const fxRate = input.local.fxRate ?? transaction.local.fxRate;
      const originalAmount = input.local.originalAmount ?? transaction.local.originalAmount;

      if (!isValidFxRate(fxRate)) {
        throw new BadRequestException('Invalid rate');
      }
      recomputed = {
        local: input.local,
        value: computeValue(originalAmount, fxRate, transaction.local.originalCurrency),
      };
    }

    // Spec 120 FR 40: the posting of a stock purchase changes only through the purchase (`paid` stays allowed,
    // with the payment `date`, which paying moves to the payment day anyway: 033 FR 6).
    if (
      transaction.stockPurchaseId !== null &&
      !input.fromStockPurchase &&
      Object.keys(input).some(
        (key) => !['accessibleOwners', 'date', 'id', 'paid', 'today'].includes(key),
      )
    ) {
      throw new UnprocessableEntityException(TRANSACTION_FROM_STOCK_PURCHASE);
    }

    // Spec 119 FR 21: the parts of a split change only through the split.
    if (transaction.splitId !== null) {
      throw new UnprocessableEntityException(SPLIT_ROW_USE_SPLIT);
    }

    // Spec 098 FR 6: the rows of a transfer, `paid` included, change through the transfer.
    if (
      transaction.category.systemKey !== null &&
      TRANSFER_KEYS.includes(transaction.category.systemKey)
    ) {
      throw new UnprocessableEntityException(TRANSFER_ROW_USE_TRANSFER);
    }

    // Spec 102 FR 22: the rows of an investment operation change through the operation.
    if (
      transaction.category.systemKey !== null &&
      INVESTMENT_KEYS.includes(transaction.category.systemKey)
    ) {
      throw new UnprocessableEntityException(INVESTMENT_ROW_USE_OPERATION);
    }

    // Payments are removed by undoing the invoice payment; adjustments can be deleted, never edited.
    if (transaction.category.systemKey === SystemCategoryKey.INVOICE_PAYMENT) {
      throw new UnprocessableEntityException('Use the invoice to change this payment');
    }
    if (transaction.category.systemKey !== null) {
      throw new UnprocessableEntityException('Balance adjustments cannot be edited');
    }

    if (transaction.installmentPlanId) {
      return this.updateInstallment(input, transaction);
    }
    if (transaction.recurrenceId) {
      // Spec 095 FR 8: recurring rows follow the date. Spec 096 FR 6: a projected occurrence may move,
      // alone, to the invoice right after its own.
      if (input.invoiceMonth !== undefined && !canMoveToNextInvoice(input, transaction)) {
        throw new UnprocessableEntityException('Recurring transactions follow the date');
      }
      if (input.scope === InstallmentEditScope.THIS_AND_NEXT && this.recurrenceRepository) {
        // Spec 188 FR 14: a managed series answers with its own code.
        const series = await this.recurrenceRepository.findById(transaction.recurrenceId);

        if (series) {
          assertNotManaged(series);
        }
      }

      assertRecurringEdit(input);
    } else if (input.scope !== undefined) {
      throw new BadRequestException(
        'Scope only applies to installments and recurring transactions',
      );
    }

    // The rules are checked against the resulting record (patch merged over the stored one).
    const owner = input.owner ?? transaction.owner;
    const ownerId = input.ownerId ?? transaction.ownerId;

    if (!hasOwnerAccess(input.accessibleOwners, { owner, ownerId })) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, { owner, ownerId });

    // Sending one source switches to it and clears the other.
    const movesToCard = input.creditCardId !== undefined;
    const movesToAccount = input.accountId !== undefined;
    const targetAccountId = movesToCard
      ? undefined
      : (input.accountId ?? transaction.accountId ?? undefined);
    const targetCardId = movesToAccount
      ? undefined
      : (input.creditCardId ?? transaction.creditCardId ?? undefined);
    const sourceChanged =
      (movesToAccount && input.accountId !== transaction.accountId) ||
      (movesToCard && input.creditCardId !== transaction.creditCardId);

    const { card } = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      accountId: targetAccountId,
      blockArchivedAccount: sourceChanged,
      blockArchivedCategory:
        input.categoryId !== undefined && input.categoryId !== transaction.categoryId,
      categoryId: input.categoryId ?? transaction.categoryId,
      creditCardId: targetCardId,
      currency: transaction.currency,
      owner,
      ownerId,
      type: input.type ?? transaction.type,
    });

    if (card && input.paid !== undefined) {
      throw new UnprocessableEntityException(CARD_FOLLOWS_INVOICE);
    }

    const needsInvoiceMonth = card !== undefined && (sourceChanged || input.date !== undefined);
    let invoiceMonth: null | string | undefined;

    // Spec 095 FR 4: a chosen month is checked against the final date and card; without one, the stored month
    // stays unless the date or the card changed. A paid month is refused by the datasource (`Invoice is paid`).
    if (input.invoiceMonth !== undefined) {
      if (
        !card ||
        !isPurchaseInvoiceAllowed(
          input.date ?? transaction.date,
          card.closingDay,
          input.invoiceMonth,
        )
      ) {
        throw new UnprocessableEntityException('Invoice is not available for this date');
      }

      invoiceMonth = input.invoiceMonth;
    } else if (card && needsInvoiceMonth) {
      invoiceMonth = invoiceMonthOf(input.date ?? transaction.date, card.closingDay);
    } else if (!card && transaction.creditCardId) {
      invoiceMonth = null;
    }

    // Paying an unpaid account row moves its date to the payment day unless the body names one (FR 6).
    const paying =
      Boolean(transaction.accountId) && !card && input.paid === true && !transaction.paid;

    const updated = await this.transactionRepository.updateTransaction({
      accountId: movesToAccount ? input.accountId : clearedWhen(movesToCard),
      categoryId: input.categoryId,
      creditCardId: movesToCard ? input.creditCardId : clearedWhen(movesToAccount),
      date: paying ? (input.date ?? input.today) : input.date,
      description: input.description,
      id: input.id,
      invoiceMonth,
      local: recomputed?.local,
      notes: input.notes,
      owner: input.owner,
      ownerId: input.ownerId,
      paid: paidFor(input, transaction, card !== undefined),
      tags: input.tags,
      type: input.type,
      value: recomputed?.value ?? input.value,
    });

    if (!card) {
      return { overLimit: false, transaction: updated };
    }

    const invoiceData = await this.computeCardInvoicesUseCase.execute({
      cards: [card],
      today: input.today,
    });

    return {
      invoiceData,
      overLimit: isOverLimit(invoiceData[0].invoices, card.limit),
      transaction: updated,
    };
  }

  // Spec 095 FR 7: the chosen invoice must be the previous, natural or next one of this installment
  // (`first + (n - 1)`); returns the months between the stored and the chosen invoice. A paid month is
  // refused by the datasource, which also moves the rows and the stored totals in one transaction.
  private async invoiceShiftOf(
    transaction: TransactionScalars,
    card: CreditCardEntity,
    invoiceMonth: string,
  ): Promise<number> {
    const plan = await this.installmentPlanRepository.findPlanById(
      transaction.installmentPlanId as string,
    );

    if (!plan) {
      throw new NotFoundException();
    }
    if (plan.prepayment) {
      throw new UnprocessableEntityException('Undo the prepayment first');
    }

    const natural = addInvoiceMonths(
      invoiceMonthOf(plan.date, card.closingDay),
      (transaction.installmentNumber as number) - 1,
    );

    if (Math.abs(monthsBetween(natural, invoiceMonth)) > 1) {
      throw new UnprocessableEntityException('Invoice is not available for this date');
    }

    return monthsBetween(transaction.invoiceMonth as string, invoiceMonth);
  }

  // Spec 030 FR 11-17: an installment changes only value, description and category, for the rows `scope` names.
  private async updateInstallment(
    input: ParsedUpdateInput,
    transaction: TransactionScalars,
  ): Promise<TransactionWithLimit> {
    if (input.paid !== undefined) {
      throw new UnprocessableEntityException(CARD_FOLLOWS_INVOICE);
    }
    if (input.accountId !== undefined || input.creditCardId !== undefined) {
      throw new UnprocessableEntityException('Edit the installment plan instead');
    }
    if (input.scope === undefined) {
      throw new BadRequestException('scope is required for installments');
    }
    if (
      input.date !== undefined ||
      input.owner !== undefined ||
      input.ownerId !== undefined ||
      input.type !== undefined
    ) {
      throw new BadRequestException('Only value, description, notes and category can change here');
    }

    const consistency = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      blockArchivedAccount: false,
      blockArchivedCategory:
        input.categoryId !== undefined && input.categoryId !== transaction.categoryId,
      categoryId: input.categoryId ?? transaction.categoryId,
      creditCardId: transaction.creditCardId as string,
      currency: transaction.currency,
      owner: transaction.owner,
      ownerId: transaction.ownerId,
      type: TransactionType.EXPENSE,
    });
    // The transaction has a credit card id, so the consistency check resolves the card.
    const card = consistency.card as CreditCardEntity;
    const invoiceShift =
      input.invoiceMonth === undefined
        ? undefined
        : await this.invoiceShiftOf(transaction, card, input.invoiceMonth);
    let updated: TransactionEntity;

    if (input.scope === InstallmentEditScope.ONLY_THIS) {
      updated = await this.transactionRepository.updateTransaction({
        categoryId: input.categoryId,
        description: input.description,
        id: input.id,
        invoiceMonth: input.invoiceMonth,
        notes: input.notes,
        tags: input.tags,
        value: input.value,
      });
    } else {
      await this.installmentPlanRepository.updateFromNumber({
        categoryId: input.categoryId,
        description: input.description,
        fromNumber: transaction.installmentNumber as number,
        invoiceMonthShift: invoiceShift === 0 ? undefined : invoiceShift,
        notes: input.notes,
        planId: transaction.installmentPlanId as string,
        tags: input.tags,
        value: input.value,
      });
      updated = (await this.transactionRepository.findTransactionById(
        input.id,
      )) as TransactionEntity;
    }

    const invoiceData = await this.computeCardInvoicesUseCase.execute({
      cards: [card],
      today: input.today,
    });

    return {
      invoiceData,
      overLimit: isOverLimit(invoiceData[0].invoices, card.limit),
      transaction: updated,
    };
  }
}

// Fix 5: `owner`/`ownerId` equal to the stored ones are dropped, so only a real owner change is checked.
function withoutSameOwner(
  input: ParsedUpdateInput,
  transaction: TransactionScalars,
): ParsedUpdateInput {
  const { owner, ownerId, ...rest } = input;
  const sameOwner =
    (owner === undefined || owner === transaction.owner) &&
    (ownerId === undefined || ownerId === transaction.ownerId);

  return sameOwner ? rest : input;
}

// Spec 096 FR 6: only `stored + 1`, only this occurrence (the 095 date check still runs below).
function canMoveToNextInvoice(input: ParsedUpdateInput, transaction: TransactionScalars): boolean {
  return (
    transaction.projected &&
    input.scope === InstallmentEditScope.ONLY_THIS &&
    transaction.invoiceMonth !== null &&
    input.invoiceMonth !== undefined &&
    monthsBetween(transaction.invoiceMonth, input.invoiceMonth) === 1
  );
}

// Spec 034 FR 21: paying (± a date) needs no scope; any other change on a recurring row is ONLY_THIS.
function assertRecurringEdit(input: ParsedUpdateInput): void {
  const onlyPaying =
    input.paid !== undefined &&
    input.accountId === undefined &&
    input.categoryId === undefined &&
    input.creditCardId === undefined &&
    input.description === undefined &&
    input.notes === undefined &&
    input.owner === undefined &&
    input.ownerId === undefined &&
    input.type === undefined &&
    input.value === undefined;

  if (onlyPaying) {
    return;
  }
  if (input.owner !== undefined || input.ownerId !== undefined) {
    throw new UnprocessableEntityException('Owner cannot change on a recurring transaction');
  }
  if (input.scope === undefined) {
    throw new UnprocessableEntityException('Choose the edit scope');
  }
  if (input.scope === InstallmentEditScope.THIS_AND_NEXT) {
    throw new UnprocessableEntityException('Use the recurrence split');
  }
  if (
    input.accountId !== undefined ||
    input.creditCardId !== undefined ||
    input.type !== undefined
  ) {
    throw new BadRequestException(
      'Only value, description, notes, category, date and paid can change here',
    );
  }
}

// Moving to a card clears the status; coming back from a card needs one (CHECK paid IS NOT NULL).
function paidFor(
  input: ParsedUpdateInput,
  transaction: TransactionScalars,
  toCard: boolean,
): boolean | null | undefined {
  if (toCard) {
    return transaction.accountId ? null : undefined;
  }
  if (transaction.creditCardId) {
    return input.paid ?? (input.date ?? transaction.date) <= input.today;
  }

  return input.paid;
}

// Sending one source clears the other column; otherwise it stays untouched.
function clearedWhen(cleared: boolean): null | undefined {
  return cleared ? null : undefined;
}

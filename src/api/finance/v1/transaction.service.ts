import { Injectable } from '@nestjs/common';

import { ReadActivitySnapshotUseCase } from '@activity/application/use-case/ReadActivitySnapshotUseCase';
import { RecordActivityUseCase } from '@activity/application/use-case/RecordActivityUseCase';
import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import {
  ConfirmAmountApiInput,
  ConfirmAmountsApiInput,
  ConfirmTransactionApiInput,
  CreateTransactionApiInput,
  TransactionItem,
  TransactionLookups,
  TransactionOutput,
  UpdateTransactionApiInput,
} from '@api/finance/v1/dto/transaction.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { resolveToday } from '@api/finance/v1/finance-query';
import { FinancingLookupsService } from '@api/finance/v1/financing-lookups.service';
import { resolveFinancingContext } from '@api/finance/v1/financing.service';
import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import { ConfirmEstimatedAmountsUseCase } from '@finance/application/use-case/ConfirmEstimatedAmountsUseCase';
import { ConfirmProjectedTransactionUseCase } from '@finance/application/use-case/ConfirmProjectedTransactionUseCase';
import { ConfirmTransactionAmountUseCase } from '@finance/application/use-case/ConfirmTransactionAmountUseCase';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';
import { DeleteTransactionUseCase } from '@finance/application/use-case/DeleteTransactionUseCase';
import { FindTransactionFinancingUseCase } from '@finance/application/use-case/FindTransactionFinancingUseCase';
import { GetTransactionByIdUseCase } from '@finance/application/use-case/GetTransactionByIdUseCase';
import { GetTransactionsUseCase } from '@finance/application/use-case/GetTransactionsUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { ResolveCardRowsPaidUseCase } from '@finance/application/use-case/ResolveCardRowsPaidUseCase';
import { SyncFinancingItemsUseCase } from '@finance/application/use-case/SyncFinancingItemsUseCase';
import { UnlinkTransactionFromFinancingUseCase } from '@finance/application/use-case/UnlinkTransactionFromFinancingUseCase';
import { UpdateTransactionUseCase } from '@finance/application/use-case/UpdateTransactionUseCase';
import { INVESTMENT_KEYS } from '@finance/domain/entity/SystemCategory';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionFilter } from '@finance/domain/entity/TransactionFilter';
import {
  InstallmentEditScope,
  TransactionExternalLock,
  TransactionSource,
} from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { FindIncomeByTransactionIdUseCase } from '@investment/application/use-case/FindIncomeByTransactionIdUseCase';
import { FindOperationByTransactionIdUseCase } from '@investment/application/use-case/FindOperationByTransactionIdUseCase';
import { FindSettlementByTransactionUseCase } from '@travel/application/use-case/FindSettlementByTransactionUseCase';
import { TripShareTargetKind } from '@travel/domain/enum';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

function toTransactionOutput(
  transaction: TransactionEntity,
  overLimit?: boolean,
): TransactionOutput {
  return {
    account: transaction.account
      ? {
          icon: transaction.account.icon,
          id: transaction.account.id,
          name: transaction.account.name,
        }
      : null,
    accountId: transaction.accountId,
    category: {
      excludeFromTotals: transaction.category.excludeFromTotals,
      icon: transaction.category.icon,
      iconColor: transaction.category.iconColor,
      id: transaction.category.id,
      name: transaction.category.name,
      systemKey: transaction.category.systemKey,
    },
    categoryId: transaction.categoryId,
    createdAt: transaction.createdAt.toISOString(),
    creditCard: transaction.creditCard
      ? {
          color: transaction.creditCard.color,
          id: transaction.creditCard.id,
          lastDigits: transaction.creditCard.lastDigits,
          title: transaction.creditCard.title,
        }
      : null,
    creditCardId: transaction.creditCardId,
    currency: transaction.currency,
    date: transaction.date,
    description: transaction.description,
    earlyPayment: transaction.earlyPayment,
    externalLock: transaction.externalLock ?? undefined,
    id: transaction.id,
    installmentCount: transaction.installmentCount,
    installmentNumber: transaction.installmentNumber,
    installmentPlanId: transaction.installmentPlanId,
    invoiceMonth: transaction.invoiceMonth,
    notes: transaction.notes,
    occurrenceCount: transaction.occurrenceCount,
    occurrenceNumber: transaction.occurrenceNumber,
    overLimit,
    owner: transaction.owner,
    ownerId: transaction.ownerId,
    paid: transaction.paid,
    projected: transaction.projected,
    recurrenceFrequency: transaction.recurrenceFrequency,
    recurrenceId: transaction.recurrenceId,
    tags: transaction.tags,
    type: transaction.type,
    updatedAt: transaction.updatedAt.toISOString(),
    value: transaction.value,
  };
}

// Spec 079: ids only, no nulls, no timestamps; the referenced entities go to `toTransactionLookups`.
function toTransactionItem(transaction: TransactionEntity, overLimit?: boolean): TransactionItem {
  return {
    accountId: transaction.accountId ?? undefined,
    categoryId: transaction.categoryId,
    creditCardId: transaction.creditCardId ?? undefined,
    currency: transaction.currency,
    date: transaction.date,
    description: transaction.description,
    earlyPayment: transaction.earlyPayment ?? undefined,
    estimated: transaction.amountEstimated ? true : undefined,
    externalLock: transaction.externalLock ?? undefined,
    id: transaction.id,
    installmentCount: transaction.installmentCount ?? undefined,
    installmentNumber: transaction.installmentNumber ?? undefined,
    installmentPlanId: transaction.installmentPlanId ?? undefined,
    invoiceMonth: transaction.invoiceMonth ?? undefined,
    iofAmount: transaction.iofAmount ?? undefined,
    local: transaction.local
      ? {
          fxRate: transaction.local.fxRate,
          originalAmount: transaction.local.originalAmount,
          originalCurrency: transaction.local.originalCurrency as CurrencyCode,
        }
      : undefined,
    notes: transaction.notes ?? undefined,
    occurrenceCount: transaction.occurrenceCount ?? undefined,
    occurrenceNumber: transaction.occurrenceNumber ?? undefined,
    overLimit,
    owner: transaction.owner,
    ownerId: transaction.ownerId,
    paid: transaction.paid,
    // Lean payload: only a projected row carries the flag.
    descriptionInherited: transaction.descriptionInherited ? true : undefined,
    financingId: transaction.financingId ?? undefined,
    projected: transaction.projected ? true : undefined,
    recurrenceFrequency: transaction.recurrenceFrequency ?? undefined,
    recurrenceId: transaction.recurrenceId ?? undefined,
    routineId: transaction.routineId ?? undefined,
    routineManaged: transaction.routineManaged ? true : undefined,
    routineTaskId: transaction.routineTaskId ?? undefined,
    splitId: transaction.splitId ?? undefined,
    splitPosition: transaction.splitPosition ?? undefined,
    stockPurchaseId: transaction.stockPurchaseId ?? undefined,
    tagIds: transaction.tags.length > 0 ? transaction.tags.map((tag) => tag.id) : undefined,
    transferId: transaction.transferId ?? undefined,
    tripId: transaction.tripId ?? undefined,
    type: transaction.type,
    value: transaction.value,
  };
}

// Exactly the entities the given rows reference, each once.
interface TransactionWithLookups {
  tripSettlement?: { settlementId: string; tripId: string };
  // Spec 102 FR 22: the operation behind an investment row, and spec 107 FR 16: the income behind a locked row.
  investment?: { assetId: string; incomeId: string } | { assetId: string; operationId: string };
  item: TransactionItem;
  lookups: TransactionLookups;
}

function toTransactionLookups(transactions: TransactionEntity[]): TransactionLookups {
  const lookups: TransactionLookups = { accounts: {}, categories: {}, creditCards: {}, tags: {} };

  for (const { account, category, creditCard, tags } of transactions) {
    if (account) {
      lookups.accounts[account.id] = { icon: account.icon, name: account.name };
    }

    lookups.categories[category.id] = {
      excludeFromTotals: category.excludeFromTotals ? true : undefined,
      icon: category.icon,
      iconColor: category.iconColor,
      name: category.name,
      systemKey: category.systemKey ?? undefined,
    };

    if (creditCard) {
      lookups.creditCards[creditCard.id] = {
        color: creditCard.color,
        lastDigits: creditCard.lastDigits,
        title: creditCard.title,
      };
    }

    for (const tag of tags) {
      lookups.tags[tag.id] = { name: tag.name };
    }
  }

  return lookups;
}
function toWithLookups(
  transaction: TransactionEntity,
  overLimit?: boolean,
): TransactionWithLookups {
  return {
    item: toTransactionItem(transaction, overLimit),
    lookups: toTransactionLookups([transaction]),
  };
}

export { toTransactionItem, toTransactionLookups, toTransactionOutput };

@Injectable()
export class TransactionService {
  constructor(
    private readonly tripLinkService: TripLinkService,
    private readonly confirmEstimatedAmountsUseCase: ConfirmEstimatedAmountsUseCase,
    private readonly confirmProjectedTransactionUseCase: ConfirmProjectedTransactionUseCase,
    private readonly confirmTransactionAmountUseCase: ConfirmTransactionAmountUseCase,
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    private readonly deleteTransactionUseCase: DeleteTransactionUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly findIncomeByTransactionIdUseCase: FindIncomeByTransactionIdUseCase,
    private readonly findSettlementByTransactionUseCase: FindSettlementByTransactionUseCase,
    private readonly findOperationByTransactionIdUseCase: FindOperationByTransactionIdUseCase,
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
    private readonly getTransactionByIdUseCase: GetTransactionByIdUseCase,
    private readonly getTransactionsUseCase: GetTransactionsUseCase,
    private readonly materializeRecurrencesUseCase: MaterializeRecurrencesUseCase,
    private readonly readActivitySnapshotUseCase: ReadActivitySnapshotUseCase,
    private readonly recordActivityUseCase: RecordActivityUseCase,
    private readonly resolveCardRowsPaidUseCase: ResolveCardRowsPaidUseCase,
    private readonly splitLookupsService: SplitLookupsService,
    private readonly transferLookupsService: TransferLookupsService,
    private readonly tripLookupsService: TripLookupsService,
    private readonly routineLookupsService: RoutineLookupsService,
    private readonly financingLookupsService: FinancingLookupsService,
    private readonly findTransactionFinancingUseCase: FindTransactionFinancingUseCase,
    private readonly syncFinancingItemsUseCase: SyncFinancingItemsUseCase,
    private readonly unlinkTransactionFromFinancingUseCase: UnlinkTransactionFromFinancingUseCase,
    private readonly updateTransactionUseCase: UpdateTransactionUseCase,
  ) {}

  // Spec 163 FR 11: all or nothing; the changed rows come with the next read of the trip.
  async confirmAmounts(userId: string, input: ConfirmAmountsApiInput) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const confirmed = await this.confirmEstimatedAmountsUseCase.execute({
      accessibleOwners,
      iofBp: input.iofBp,
      items: input.items,
    });

    return {
      items: confirmed.map((item) => ({ ...item, amountEstimated: false as const })),
      lookups: {},
    };
  }

  // Spec 145 rule 17: the real BRL amount of an estimated row.
  async confirm(
    userId: string,
    id: string,
    input: ConfirmTransactionApiInput,
    today?: string,
  ): Promise<TransactionWithLookups> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const { invoiceData, overLimit, transaction } =
      await this.confirmProjectedTransactionUseCase.execute({
        ...input,
        accessibleOwners,
        id,
        today: resolveToday(today),
      });
    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      invoiceData,
      today: resolveToday(today),
      transactions: [transaction],
    });

    const created = toWithLookups(resolved, transaction.creditCardId ? overLimit : undefined);

    return {
      ...created,
      lookups: await this.financingLookupsService.attach(
        accessibleOwners,
        [resolved],
        await this.routineLookupsService.attach(
          accessibleOwners,
          [resolved],
          await this.tripLookupsService.attach(accessibleOwners, [resolved], created.lookups),
        ),
      ),
    };
  }

  async confirmAmount(
    userId: string,
    id: string,
    input: ConfirmAmountApiInput,
    today?: string,
  ): Promise<TransactionWithLookups> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const { invoiceData, overLimit, transaction } =
      await this.confirmTransactionAmountUseCase.execute({
        accessibleOwners,
        id,
        iofAmount: input.iofAmount,
        today: resolveToday(today),
        value: input.value,
      });
    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      invoiceData,
      today: resolveToday(today),
      transactions: [transaction],
    });

    const created = toWithLookups(resolved, transaction.creditCardId ? overLimit : undefined);

    return {
      ...created,
      lookups: await this.financingLookupsService.attach(
        accessibleOwners,
        [resolved],
        await this.routineLookupsService.attach(
          accessibleOwners,
          [resolved],
          await this.tripLookupsService.attach(accessibleOwners, [resolved], created.lookups),
        ),
      ),
    };
  }

  async create(
    userId: string,
    input: CreateTransactionApiInput,
    today?: string,
  ): Promise<TransactionWithLookups> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const { inboxItemId, tripBookingId, tripId, ...fields } = input;
    // Spec 165 FR 6/30: the record writes a second history entry for the inbox item (OPEN -> RECORDED) in the same
    // ambient transaction the route's `@RecordsActivity` opened. "Before" is read before the create touches the item.
    const inboxBefore = inboxItemId
      ? await this.readActivitySnapshotUseCase.execute({
          entityType: ActivityEntityType.INBOX_ITEM,
          id: inboxItemId,
        })
      : null;
    const { invoiceData, overLimit, transaction } = await this.createTransactionUseCase.execute({
      ...fields,
      ...(inboxItemId ? { inboxItemId, recordedBy: userId } : {}),
      ...(await this.tripLinkService.resolve(accessibleOwners, tripId, tripBookingId)),
      accessibleOwners,
      today: resolveToday(today),
    });

    if (inboxItemId) {
      const [inboxAfter, user] = await Promise.all([
        this.readActivitySnapshotUseCase.execute({
          entityType: ActivityEntityType.INBOX_ITEM,
          id: inboxItemId,
        }),
        this.findUserByIdUseCase.execute({ id: userId }),
      ]);

      await this.recordActivityUseCase.execute({
        action: ActivityAction.UPDATE,
        actor: { id: user.id, name: user.name },
        after: inboxAfter,
        batch: false,
        before: inboxBefore,
      });
    }

    await this.tripLinkService.applyDefaultShare(tripId, {
      id: transaction.id,
      kind: TripShareTargetKind.TRANSACTION,
    });

    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      invoiceData,
      today: resolveToday(today),
      transactions: [transaction],
    });

    return toWithLookups(resolved, transaction.creditCardId ? overLimit : undefined);
  }

  async delete(userId: string, id: string, scope?: InstallmentEditScope): Promise<void> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const financingId = await this.findTransactionFinancingUseCase.execute({ transactionId: id });

    await this.deleteTransactionUseCase.execute({ accessibleOwners, id, scope });

    if (financingId) {
      await this.syncFinancingItemsUseCase.execute({
        financingIds: [financingId],
        today: resolveFinancingContext({}).today,
      });
    }
  }

  async findAll(
    userId: string,
    ownerIds?: string[],
    filter: {
      cursor?: string;
      filter?: TransactionFilter;
      invoiceMonth?: string;
      limit?: number;
      source?: TransactionSource;
    } = {},
    today?: string,
  ): Promise<{ items: TransactionItem[]; lookups: TransactionLookups; nextCursor: null | string }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    // Real occurrences up to the end of this month exist before the list is read (spec 034 FR 9).
    await this.materializeRecurrencesUseCase.execute({
      accessibleOwners,
      ownerIds,
      today: resolveToday(today),
    });

    const {
      invoiceData,
      items: transactions,
      nextCursor,
    } = await this.getTransactionsUseCase.execute({
      accessibleOwners,
      ownerIds,
      ...filter,
      today: resolveToday(today),
    });

    const resolved = await this.resolveCardRowsPaidUseCase.execute({
      invoiceData,
      paid: filter.filter?.paid,
      today: resolveToday(today),
      transactions,
    });

    return {
      items: resolved.map((transaction) => toTransactionItem(transaction)),
      lookups: await this.splitLookupsService.attach(
        accessibleOwners,
        resolved,
        await this.transferLookupsService.attach(
          accessibleOwners,
          resolved,
          await this.financingLookupsService.attach(
            accessibleOwners,
            resolved,
            await this.routineLookupsService.attach(
              accessibleOwners,
              resolved,
              await this.tripLookupsService.attach(
                accessibleOwners,
                resolved,
                toTransactionLookups(resolved),
              ),
            ),
          ),
        ),
      ),
      nextCursor,
    };
  }

  // Spec 077: one row for the edit form; a card purchase gets its `paid` from its invoice like in the list.
  async findById(userId: string, id: string, today?: string): Promise<TransactionWithLookups> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const transaction = await this.getTransactionByIdUseCase.execute({ accessibleOwners, id });
    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      today: resolveToday(today),
      transactions: [transaction],
    });

    const withLookups = toWithLookups(resolved);
    const investment = await this.findInvestmentLink(resolved);
    // Spec 160 FR 11: no extra query unless the row carries the settlement lock.
    const tripSettlement =
      resolved.externalLock === TransactionExternalLock.TRIP_SETTLEMENT
        ? await this.findSettlementByTransactionUseCase.execute({ transactionId: resolved.id })
        : null;

    return {
      ...withLookups,
      ...(investment ? { investment } : {}),
      ...(tripSettlement ? { tripSettlement } : {}),
      lookups: await this.splitLookupsService.attach(
        accessibleOwners,
        [resolved],
        await this.transferLookupsService.attach(
          accessibleOwners,
          [resolved],
          await this.financingLookupsService.attach(
            accessibleOwners,
            [resolved],
            await this.routineLookupsService.attach(
              accessibleOwners,
              [resolved],
              await this.tripLookupsService.attach(
                accessibleOwners,
                [resolved],
                withLookups.lookups,
              ),
            ),
          ),
        ),
      ),
    };
  }

  // Spec 102 FR 22 and spec 107 FR 16: the operation or income behind an investment row, so the app can open it.
  private async findInvestmentLink(
    row: TransactionEntity,
  ): Promise<TransactionWithLookups['investment']> {
    if (row.externalLock === TransactionExternalLock.TRIP_SETTLEMENT) {
      return undefined;
    }
    if (row.externalLock === TransactionExternalLock.INVESTMENT) {
      return this.findIncomeByTransactionIdUseCase.execute({ transactionId: row.id });
    }

    const systemKey = row.category.systemKey;

    return systemKey !== null && INVESTMENT_KEYS.includes(systemKey)
      ? this.findOperationByTransactionIdUseCase.execute({ transactionId: row.id })
      : undefined;
  }

  async update(
    userId: string,
    id: string,
    input: UpdateTransactionApiInput,
    today?: string,
  ): Promise<TransactionWithLookups> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    // Spec 167 FR 26: `financingId: null` unlinks the row (and recalculates the financing) before the edit.
    const { financingId: unlink, ...fields } = input;

    if (unlink === null) {
      await this.unlinkTransactionFromFinancingUseCase.execute({
        accessibleOwners,
        today: resolveToday(today),
        transactionId: id,
      });
    }

    const { invoiceData, overLimit, transaction } = await this.updateTransactionUseCase.execute({
      ...fields,
      accessibleOwners,
      id,
      today: resolveToday(today),
    });

    // FR 15: a changed amount, date or paid flag of a payment row recalculates the open item.
    if (transaction.financingId) {
      await this.syncFinancingItemsUseCase.execute({
        financingIds: [transaction.financingId],
        today: resolveToday(today),
      });
    }
    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      invoiceData,
      today: resolveToday(today),
      transactions: [transaction],
    });

    return toWithLookups(resolved, transaction.creditCardId ? overLimit : undefined);
  }
}

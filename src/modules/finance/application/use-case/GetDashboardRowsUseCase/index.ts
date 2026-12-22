import { Inject } from '@nestjs/common';

import {
  GetDashboardRowsInput,
  GetDashboardRowsSchema,
} from '@finance/application/dto/GetDashboardRows';
import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { ExpandCategoryIdsUseCase } from '@finance/application/use-case/ExpandCategoryIdsUseCase';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { LoadFilterCategoriesUseCase } from '@finance/application/use-case/LoadFilterCategoriesUseCase';
import { ResolveSearchCategoryIdsUseCase } from '@finance/application/use-case/ResolveSearchCategoryIdsUseCase';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { TransactionSource, TransactionType } from '@finance/domain/enum';
import {
  IFinanceCreditCardRepository,
  IFinanceTransactionRepository,
} from '@finance/domain/repository';
import { filterInbox } from '@finance/domain/service/InboxProjection';
import { addInvoiceMonths, invoiceBuilderFor } from '@finance/domain/service/InvoiceCalculator';
import { lastDayOfMonth } from '@finance/domain/service/RecurrenceSchedule';
import { parseAmountQuery } from '@finance/domain/service/TransactionSearch';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// One grouped amount that counts in the dashboard, already placed on its counting date (spec 046 §5.3).
export interface DashboardRow {
  amount: number;
  // `YYYY-MM-DD` the amount counts on: the row date, or the date its invoice was paid / is expected.
  bucketDate: string;
  // Spec 166: null for an open item without category.
  categoryId: null | string;
  count: number;
  // Spec 166: the amount comes from an open "To record" item (always projected).
  inbox?: boolean;
  projected: boolean;
  tagId: null | string;
  type: TransactionType;
}

interface CountedInvoice {
  date: string;
  realized: boolean;
}

// Spec 046 FR 5-9: account rows on their date, card rows on the date their invoice was paid (unpaid invoice → its
// list date, projected). Unpaid rows of earlier months are never counted; the current month's unpaid rows are projected.
export class GetDashboardRowsUseCase implements UseCaseWithParams<
  GetDashboardRowsInput,
  DashboardRow[]
> {
  constructor(
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject('IFinanceCreditCardRepository')
    private readonly creditCardRepository: IFinanceCreditCardRepository,
    @Inject(ExpandCategoryIdsUseCase)
    private readonly expandCategoryIdsUseCase: ExpandCategoryIdsUseCase,
    @Inject(GetProjectionsUseCase)
    private readonly getProjectionsUseCase: GetProjectionsUseCase,
    @Inject(LoadFilterCategoriesUseCase)
    private readonly loadFilterCategoriesUseCase: LoadFilterCategoriesUseCase,
    @Inject(ResolveSearchCategoryIdsUseCase)
    private readonly resolveSearchCategoryIdsUseCase: ResolveSearchCategoryIdsUseCase,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: GetDashboardRowsInput): Promise<DashboardRow[]> {
    const input = validate(GetDashboardRowsSchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return [];
    }

    const filter = input.filter ?? {};
    const source = effectiveSource(filter);
    const monthStart = `${input.today.slice(0, 7)}-01`;
    const categories =
      input.preloaded?.categories ??
      (await this.loadFilterCategoriesUseCase.execute({
        accessibleOwners: input.accessibleOwners,
        filter,
      }));
    const categoryIds = filter.categoryIds?.length
      ? await this.expandCategoryIdsUseCase.execute({
          accessibleOwners: input.accessibleOwners,
          categoryIds: filter.categoryIds,
          preloaded: { categories },
        })
      : undefined;
    const invoices =
      source === TransactionSource.ACCOUNT
        ? new Map<string, CountedInvoice>()
        : await this.countedInvoices({
            creditCardIds: filter.creditCardIds,
            from: input.from,
            owners,
            paid: filter.paid,
            preloadedCards: input.preloaded?.cards,
            to: input.to,
            today: input.today,
          });
    // Spec 059 FR 14-15: the text filter also matches the category (and its ancestors) and the amount.
    const searchCategoryIds = filter.q
      ? await this.resolveSearchCategoryIdsUseCase.execute({
          accessibleOwners: input.accessibleOwners,
          preloaded: { categories },
          q: filter.q,
        })
      : undefined;
    const sums = await this.transactionRepository.sumDashboardRows({
      accountIds: filter.accountIds,
      amountRange: (filter.q ? parseAmountQuery(filter.q) : null) ?? undefined,
      byTag: input.byTag,
      categoryIds,
      creditCardIds: filter.creditCardIds,
      currency: input.currency,
      from: input.from,
      invoiceRefs: [...invoices.keys()].map((key) => {
        const [creditCardId, invoiceMonth] = key.split('|');

        return { creditCardId, invoiceMonth };
      }),
      owners,
      q: filter.q,
      searchCategoryIds,
      source,
      tagIds: filter.tagIds,
      to: input.to,
    });

    const stored = sums.flatMap((sum) => {
      const counted = countedOf(sum, invoices);

      if (!counted || (!counted.realized && counted.date < monthStart)) {
        return [];
      }
      // Spec 096 FR 11: a projected card purchase never counts as realized, whatever its invoice owes.
      const realized = counted.realized && !sum.projected;

      if (filter.paid !== undefined && realized !== filter.paid) {
        return [];
      }

      return [
        {
          amount: sum.amount,
          bucketDate: counted.date,
          categoryId: sum.categoryId,
          count: sum.count,
          projected: !realized,
          tagId: sum.tagId,
          type: sum.type,
        },
      ];
    });

    return [
      ...stored,
      ...(await this.projectedRows(input, source, categories)),
      ...(await this.inboxRows(input, source, categories)),
    ];
  }

  // Spec 166 FR 8: an open item is a projected row on its counting day; it never counts as realized.
  private async inboxRows(
    input: GetDashboardRowsInput,
    source: TransactionSource | undefined,
    categories: CategoryEntity[] | undefined,
  ): Promise<DashboardRow[]> {
    const filter = input.filter ?? {};

    if (!input.inbox?.length || filter.tagIds?.length) {
      return [];
    }

    const categoryIds = filter.categoryIds?.length
      ? await this.expandCategoryIdsUseCase.execute({
          accessibleOwners: input.accessibleOwners,
          categoryIds: filter.categoryIds,
          preloaded: categories ? { categories } : undefined,
        })
      : undefined;
    const matching = filterInbox(input.inbox, {
      accountIds: filter.accountIds,
      categoryIds,
      creditCardIds: filter.creditCardIds,
      paid: filter.paid,
      q: filter.q,
    });

    return matching.flatMap((item) =>
      item.outsideTotals ||
      item.effectiveDate < input.from ||
      item.effectiveDate > input.to ||
      (source === TransactionSource.ACCOUNT && item.creditCardId !== null) ||
      (source === TransactionSource.CARD && item.creditCardId === null)
        ? []
        : [
            {
              amount: item.amount,
              bucketDate: item.effectiveDate,
              categoryId: item.categoryId,
              count: 1,
              inbox: true,
              projected: true,
              tagId: null,
              type: item.signed > 0 ? TransactionType.INCOME : TransactionType.EXPENSE,
            },
          ],
    );
  }

  // Spec 053 FR 11: the recurrence occurrences after the end of the current month exist only as projections.
  // A series ends when its source is archived (spec 034), so the active-only lookup already follows the 052 rule.
  private async projectedRows(
    input: GetDashboardRowsInput,
    source: TransactionSource | undefined,
    categories: CategoryEntity[] | undefined,
  ): Promise<DashboardRow[]> {
    const filter = input.filter ?? {};
    const horizon = lastDayOfMonth(input.today);

    if (filter.paid === true || input.to <= horizon) {
      return [];
    }

    const todayMonth = input.today.slice(0, 7);
    const firstMonth = addInvoiceMonths(todayMonth, 1);
    const fromMonth = input.from.slice(0, 7) > firstMonth ? input.from.slice(0, 7) : firstMonth;
    const occurrences = await this.getProjectionsUseCase.executeChunked({
      accessibleOwners: input.accessibleOwners,
      filter: {
        accountIds: filter.accountIds,
        categoryIds: filter.categoryIds,
        creditCardIds: filter.creditCardIds,
        q: filter.q,
        tagIds: filter.tagIds,
      },
      from: fromMonth,
      ownerIds: input.ownerIds,
      preloaded: { categories },
      to: input.to.slice(0, 7),
      today: input.today,
    });

    return occurrences.flatMap((item) => {
      const onCard = item.creditCard !== null;
      const date = onCard ? item.invoiceListDate : item.date;

      if (
        !date ||
        // Spec 098: the sides of a transfer series are not income or expense.
        item.category.excludeFromTotals ||
        date < input.from ||
        date > input.to ||
        item.currency !== input.currency ||
        (source === TransactionSource.ACCOUNT && onCard) ||
        (source === TransactionSource.CARD && !onCard)
      ) {
        return [];
      }

      const tagIds = input.byTag && item.tags.length > 0 ? item.tags.map((tag) => tag.id) : [null];

      return tagIds.map((tagId) => ({
        amount: item.value,
        bucketDate: date,
        categoryId: item.category.id,
        count: 1,
        projected: true,
        tagId,
        type: item.type,
      }));
    });
  }

  // The invoices that count in [from, to]: key `cardId|YYYY-MM` → the date they count on.
  private async countedInvoices(params: {
    creditCardIds?: string[];
    from: string;
    owners: ReturnType<typeof narrowOwners>;
    paid?: boolean;
    preloadedCards?: CreditCardEntity[];
    to: string;
    today: string;
  }): Promise<Map<string, CountedInvoice>> {
    const wanted = params.creditCardIds?.length ? new Set(params.creditCardIds) : undefined;
    const cards = (
      params.preloadedCards ?? (await this.creditCardRepository.findCreditCards(params.owners))
    ).filter((card) => !wanted || wanted.has(card.id));
    const data = await this.computeCardInvoicesUseCase.execute({ cards, today: params.today });
    const monthStart = `${params.today.slice(0, 7)}-01`;
    const counted = new Map<string, CountedInvoice>();

    for (const item of data) {
      const months = new Set([
        ...item.payments.map((payment) => payment.referenceMonth),
        ...item.totals.map((total) => total.invoiceMonth),
      ]);

      const invoiceOf = invoiceBuilderFor(item.card, item.totals, item.payments, params.today);

      for (const month of months) {
        const invoice = invoiceOf(month);
        // A paid invoice counts on the day it was paid; one covered by credits and early payments on its due date.
        const realized = invoice.payment !== null || invoice.amountDue <= 0;
        const date = invoice.payment?.paidOn ?? (realized ? invoice.dueDate : invoice.paymentDate);

        if (date < params.from || date > params.to || (!realized && date < monthStart)) {
          continue;
        }

        counted.set(`${item.card.id}|${month}`, { date, realized });
      }
    }

    return counted;
  }
}

function countedOf(
  sum: {
    creditCardId: null | string;
    date: null | string;
    invoiceMonth: null | string;
    paid: boolean | null;
  },
  invoices: Map<string, CountedInvoice>,
): CountedInvoice | undefined {
  if (sum.creditCardId && sum.invoiceMonth) {
    return invoices.get(`${sum.creditCardId}|${sum.invoiceMonth}`);
  }

  return sum.date ? { date: sum.date, realized: sum.paid === true } : undefined;
}

// Accounts picked without cards (or the other way around) narrow the sources to what was picked.
function effectiveSource(filter: {
  accountIds?: string[];
  creditCardIds?: string[];
  source?: TransactionSource;
}): TransactionSource | undefined {
  if (filter.source) {
    return filter.source;
  }
  if (filter.accountIds?.length && !filter.creditCardIds?.length) {
    return TransactionSource.ACCOUNT;
  }

  return filter.creditCardIds?.length && !filter.accountIds?.length
    ? TransactionSource.CARD
    : undefined;
}

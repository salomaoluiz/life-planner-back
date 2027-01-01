import { Injectable } from '@nestjs/common';

import { toDailyBalancesOutput } from '@api/finance/v1/account.service';
import { MonthOutputShape } from '@api/finance/v1/dto/month.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { resolveToday } from '@api/finance/v1/finance-query';
import { FinancingLookupsService } from '@api/finance/v1/financing-lookups.service';
import { toMonthInboxOutput } from '@api/finance/v1/inbox-projection-output';
import { toDetailOutput } from '@api/finance/v1/invoice.service';
import { toProjectedOutput } from '@api/finance/v1/recurrence.service';
import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { toTransactionItem, toTransactionLookups } from '@api/finance/v1/transaction.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import { ExpandCategoryIdsUseCase } from '@finance/application/use-case/ExpandCategoryIdsUseCase';
import {
  GetDailyBalancesUseCase,
  MAX_BALANCE_MONTHS_AHEAD,
} from '@finance/application/use-case/GetDailyBalancesUseCase';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { GetInvoicesForListUseCase } from '@finance/application/use-case/GetInvoicesForListUseCase';
import { GetMonthSummaryUseCase } from '@finance/application/use-case/GetMonthSummaryUseCase';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { GetTransactionsUseCase } from '@finance/application/use-case/GetTransactionsUseCase';
import { LoadFilterCategoriesUseCase } from '@finance/application/use-case/LoadFilterCategoriesUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionFilter } from '@finance/domain/entity/TransactionFilter';
import { CurrencyCode, DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { filterInbox, InboxProjectionItem } from '@finance/domain/service/InboxProjection';
import { addInvoiceMonths } from '@finance/domain/service/InvoiceCalculator';
import { lastDayOfMonth } from '@finance/domain/service/RecurrenceSchedule';

// One page of rows; the summary walks the following pages itself (spec 080 FR 3).
const MONTH_ROWS_LIMIT = 500;

@Injectable()
export class MonthService {
  constructor(
    private readonly expandCategoryIdsUseCase: ExpandCategoryIdsUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getDailyBalancesUseCase: GetDailyBalancesUseCase,
    private readonly getInboxProjectionUseCase: GetInboxProjectionUseCase,
    private readonly getInvoicesForListUseCase: GetInvoicesForListUseCase,
    private readonly getMonthSummaryUseCase: GetMonthSummaryUseCase,
    private readonly getProjectionsUseCase: GetProjectionsUseCase,
    private readonly getTransactionsUseCase: GetTransactionsUseCase,
    private readonly loadFilterCategoriesUseCase: LoadFilterCategoriesUseCase,
    private readonly materializeRecurrencesUseCase: MaterializeRecurrencesUseCase,
    private readonly splitLookupsService: SplitLookupsService,
    private readonly transferLookupsService: TransferLookupsService,
    private readonly tripLookupsService: TripLookupsService,
    private readonly routineLookupsService: RoutineLookupsService,
    private readonly financingLookupsService: FinancingLookupsService,
  ) {}

  async find(
    userId: string,
    month: string,
    ownerIds?: string[],
    filter?: TransactionFilter,
    today?: string,
    currency: CurrencyCode = DEFAULT_CURRENCY,
    includeInbox = true,
    locale?: 'en-US' | 'pt-BR',
  ): Promise<MonthOutputShape> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const resolvedToday = resolveToday(today);
    const currentMonth = resolvedToday.slice(0, 7);
    // Spec 103: rows, invoices and projections follow the requested currency.
    const currencyFilter: TransactionFilter = { ...filter, currency };
    const monthFilter: TransactionFilter = {
      ...currencyFilter,
      from: `${month}-01`,
      to: lastDayOfMonth(`${month}-01`),
    };

    // Spec 083: the categories a filter needs are read once for the rows, the invoices and the projections.
    const categories = await this.loadFilterCategoriesUseCase.execute({ accessibleOwners, filter });
    const preloaded = categories ? { categories } : undefined;

    // Once per request, not once per part (spec 080 FR 2).
    await this.materializeRecurrencesUseCase.execute({
      accessibleOwners,
      ownerIds,
      today: resolvedToday,
    });

    // Spec 166: the open items are read once and shared by the balances, the invoices and the summary.
    const inbox = await this.getInboxProjectionUseCase.execute({
      accessibleOwners,
      currency,
      includeInbox,
      // Spec 172 FR 16: a month after the current one also lists the upcoming items (none are read before).
      includeUpcoming: true,
      locale,
      ownerIds,
      today: resolvedToday,
      until: lastDayOfMonth(`${month}-01`),
    });

    const [page, invoices, dailyBalances, projections] = await Promise.all([
      this.getTransactionsUseCase.execute({
        accessibleOwners,
        filter: monthFilter,
        limit: MONTH_ROWS_LIMIT,
        ownerIds,
        preloaded,
        today: resolvedToday,
      }),
      this.getInvoicesForListUseCase.execute({
        accessibleOwners,
        filter: currencyFilter,
        inbox,
        month,
        ownerIds,
        preloaded,
        today: resolvedToday,
      }),
      // Past the balance horizon the screen simply has no balances; it must not fail as a whole.
      month > addInvoiceMonths(currentMonth, MAX_BALANCE_MONTHS_AHEAD)
        ? Promise.resolve({ accounts: [], days: [], month })
        : this.getDailyBalancesUseCase.execute({
            accessibleOwners,
            currency,
            inbox,
            month,
            ownerIds,
            today: resolvedToday,
          }),
      // Only the months after the current one have projections; a card purchase lands on an invoice up to
      // two months later, so the range looks that far back. Spec 188 FR 7: the current and past months list just the
      // open occurrence of the series routine tasks drive (one read of those series, nothing else).
      month > currentMonth
        ? this.getProjectionsUseCase.execute({
            accessibleOwners,
            filter: currencyFilter,
            from: laterMonth(addInvoiceMonths(month, -2), addInvoiceMonths(currentMonth, 1)),
            ownerIds,
            preloaded,
            to: month,
            today: resolvedToday,
          })
        : this.getProjectionsUseCase.execute({
            accessibleOwners,
            filter: currencyFilter,
            from: addInvoiceMonths(month, -2),
            managedOnly: true,
            ownerIds,
            preloaded,
            to: month,
            today: resolvedToday,
          }),
    ]);

    const accountRows = [...page.items];
    let nextCursor = page.nextCursor;

    while (nextCursor) {
      const next = await this.getTransactionsUseCase.execute({
        accessibleOwners,
        cursor: nextCursor,
        filter: monthFilter,
        limit: MONTH_ROWS_LIMIT,
        ownerIds,
        preloaded,
        today: resolvedToday,
      });

      accountRows.push(...next.items);
      nextCursor = next.nextCursor;
    }

    const monthInbox = await this.monthInbox(accessibleOwners, inbox, month, filter, categories);
    const summary = await this.getMonthSummaryUseCase.execute({
      accountRows,
      currency,
      inbox: monthInbox,
      invoices,
      month,
      projections,
    });

    const invoiceSplits = await this.splitLookupsService.forInvoices(accessibleOwners, invoices);

    const { inboxCount, inboxExpense, inboxIncome, ...baseSummary } = summary;

    return {
      dailyBalances: toDailyBalancesOutput(dailyBalances),
      ...(monthInbox.length > 0
        ? { inbox: monthInbox.map((item) => toMonthInboxOutput(item)) }
        : {}),
      invoices: invoices.map((detail, index) => toDetailOutput(detail, invoiceSplits[index])),
      lookups: await this.splitLookupsService.attach(
        accessibleOwners,
        page.items,
        await this.transferLookupsService.attach(
          accessibleOwners,
          page.items,
          await this.financingLookupsService.attach(
            accessibleOwners,
            page.items,
            await this.routineLookupsService.attach(
              accessibleOwners,
              page.items,
              await this.tripLookupsService.attach(
                accessibleOwners,
                page.items,
                toTransactionLookups(page.items),
              ),
            ),
          ),
        ),
      ),
      month,
      projections: projections.map((item) => toProjectedOutput(item)),
      rows: {
        items: page.items.map((row: TransactionEntity) => toTransactionItem(row)),
        nextCursor: page.nextCursor,
      },
      summary:
        inboxCount > 0 ? { ...baseSummary, inboxCount, inboxExpense, inboxIncome } : baseSummary,
    };
  }

  // Spec 166 FR 15-16: the items whose counting day is in the month and that follow the list filters.
  private async monthInbox(
    accessibleOwners: OwnerAccess[],
    inbox: InboxProjectionItem[],
    month: string,
    filter: TransactionFilter | undefined,
    categories: CategoryEntity[] | undefined,
  ) {
    const inMonth = inbox.filter((item) => item.effectiveDate.slice(0, 7) === month);

    if (inMonth.length === 0) {
      return inMonth;
    }

    const categoryIds = filter?.categoryIds?.length
      ? await this.expandCategoryIdsUseCase.execute({
          accessibleOwners,
          categoryIds: filter.categoryIds,
          preloaded: categories ? { categories } : undefined,
        })
      : undefined;

    return filterInbox(inMonth, filter && { ...filter, categoryIds });
  }
}

function laterMonth(a: string, b: string): string {
  return a > b ? a : b;
}

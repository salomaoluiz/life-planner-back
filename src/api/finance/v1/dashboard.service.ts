import { Injectable } from '@nestjs/common';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { DashboardCommonInput } from '@finance/application/dto/GetDashboardRows';
import { GetBalanceSeriesUseCase } from '@finance/application/use-case/GetBalanceSeriesUseCase';
import { GetDashboardSummaryUseCase } from '@finance/application/use-case/GetDashboardSummaryUseCase';
import { GetFinanceTotalsUseCase } from '@finance/application/use-case/GetFinanceTotalsUseCase';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { TransactionType } from '@finance/domain/enum';

// The request without the owners the caller can reach (resolved here, once per request).
export type DashboardRequest = { includeInbox?: boolean } & Omit<
  DashboardCommonInput,
  'accessibleOwners' | 'inbox'
>;

@Injectable()
export class DashboardService {
  constructor(
    private readonly financeAccessService: FinanceAccessService,
    private readonly getBalanceSeriesUseCase: GetBalanceSeriesUseCase,
    private readonly getDashboardSummaryUseCase: GetDashboardSummaryUseCase,
    private readonly getFinanceTotalsUseCase: GetFinanceTotalsUseCase,
    private readonly getInboxProjectionUseCase: GetInboxProjectionUseCase,
    private readonly materializeRecurrencesUseCase: MaterializeRecurrencesUseCase,
  ) {}

  async getBalanceSeries(
    userId: string,
    request: DashboardRequest,
    granularity: 'DAY' | 'MONTH' | 'WEEK',
  ) {
    const accessibleOwners = await this.prepare(userId, request);

    const series = await this.getBalanceSeriesUseCase.execute({
      ...request,
      accessibleOwners,
      granularity,
      inbox: await this.inboxOf(accessibleOwners, request),
    });

    // Spec 166: the lean payload carries `inbox` only on the points that have it.
    return {
      ...series,
      points: series.points.map(({ inbox, ...point }) =>
        inbox === 0 ? point : { ...point, inbox },
      ),
    };
  }

  async getSummary(userId: string, request: DashboardRequest) {
    const accessibleOwners = await this.prepare(userId, request);

    return this.getDashboardSummaryUseCase.execute({
      ...request,
      accessibleOwners,
      inbox: await this.inboxOf(accessibleOwners, request),
    });
  }

  async getTotals(
    userId: string,
    request: DashboardRequest,
    totals: {
      groupBy: 'CATEGORY' | 'PERIOD' | 'TAG';
      parentId?: string;
      type?: keyof typeof TransactionType;
    },
  ) {
    const accessibleOwners = await this.prepare(userId, request);

    return this.getFinanceTotalsUseCase.execute({
      ...request,
      ...totals,
      accessibleOwners,
      inbox: await this.inboxOf(accessibleOwners, request),
      type: totals.type === undefined ? undefined : TransactionType[totals.type],
    });
  }

  // Spec 166: the open items of the request, read once and shared by every dashboard read.
  private async inboxOf(
    accessibleOwners: Awaited<ReturnType<FinanceAccessService['resolve']>>,
    request: DashboardRequest,
  ) {
    return this.getInboxProjectionUseCase.execute({
      accessibleOwners,
      currency: request.currency,
      includeInbox: request.includeInbox,
      // Spec 172 FR 16: the projected side of the months after the current one counts the upcoming items.
      includeUpcoming: true,
      ownerIds: request.ownerIds,
      today: request.today,
      until: request.to,
    });
  }

  // Due recurring occurrences become real rows before anything is summed (spec 035 FR 17).
  private async prepare(userId: string, request: DashboardRequest) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    await this.materializeRecurrencesUseCase.execute({
      accessibleOwners,
      ownerIds: request.ownerIds,
      today: request.today,
    });

    return accessibleOwners;
  }
}

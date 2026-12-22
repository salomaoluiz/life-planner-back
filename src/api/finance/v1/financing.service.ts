import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import {
  AdjustFinancingBalanceApiSchema,
  AmortizeFinancingApiSchema,
  ChangeFinancingTermApiSchema,
  CreateFinancingApi,
  FinancingDetailApi,
  FinancingHistoryPageApi,
  FinancingSummaryApi,
  ScheduleRowApi,
  SimulateFinancingApiSchema,
  UpdateFinancingApiSchema,
} from '@api/finance/v1/dto/financing.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import {
  toFinancingDetail,
  toFinancingSummary,
  toScheduleRows,
} from '@api/finance/v1/financing-output';
import { AdjustFinancingBalanceUseCase } from '@finance/application/use-case/AdjustFinancingBalanceUseCase';
import { AmortizeFinancingUseCase } from '@finance/application/use-case/AmortizeFinancingUseCase';
import { ChangeFinancingTermUseCase } from '@finance/application/use-case/ChangeFinancingTermUseCase';
import { CreateFinancingUseCase } from '@finance/application/use-case/CreateFinancingUseCase';
import { DeleteFinancingEventUseCase } from '@finance/application/use-case/DeleteFinancingEventUseCase';
import { DeleteFinancingUseCase } from '@finance/application/use-case/DeleteFinancingUseCase';
import { GetFinancingHistoryUseCase } from '@finance/application/use-case/GetFinancingHistoryUseCase';
import { GetFinancingsUseCase } from '@finance/application/use-case/GetFinancingsUseCase';
import { GetFinancingUseCase } from '@finance/application/use-case/GetFinancingUseCase';
import { PreviewFinancingUseCase } from '@finance/application/use-case/PreviewFinancingUseCase';
import { SimulateFinancingUseCase } from '@finance/application/use-case/SimulateFinancingUseCase';
import { UpdateFinancingUseCase } from '@finance/application/use-case/UpdateFinancingUseCase';
import { FinancingLocale } from '@finance/domain/service/FinancingMessages';
import { localMoment } from '@notification/domain/service/NotificationClock';

export interface FinancingContext {
  locale: FinancingLocale;
  today: string;
}

const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

// The client's calendar date and language (`?today=&locale=`); São Paulo and pt-BR when absent.
export function resolveFinancingContext(query: {
  locale?: FinancingLocale;
  today?: string;
}): FinancingContext {
  return {
    locale: query.locale ?? 'pt-BR',
    today: query.today ?? localMoment(new Date(), DEFAULT_TIME_ZONE).date,
  };
}

// Spec 167 §7: aggregates the financing use cases into the response shapes of the API.
@Injectable()
export class FinancingService {
  constructor(
    private readonly adjustFinancingBalanceUseCase: AdjustFinancingBalanceUseCase,
    private readonly amortizeFinancingUseCase: AmortizeFinancingUseCase,
    private readonly changeFinancingTermUseCase: ChangeFinancingTermUseCase,
    private readonly createFinancingUseCase: CreateFinancingUseCase,
    private readonly deleteFinancingEventUseCase: DeleteFinancingEventUseCase,
    private readonly deleteFinancingUseCase: DeleteFinancingUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getFinancingHistoryUseCase: GetFinancingHistoryUseCase,
    private readonly getFinancingUseCase: GetFinancingUseCase,
    private readonly getFinancingsUseCase: GetFinancingsUseCase,
    private readonly previewFinancingUseCase: PreviewFinancingUseCase,
    private readonly simulateFinancingUseCase: SimulateFinancingUseCase,
    private readonly updateFinancingUseCase: UpdateFinancingUseCase,
  ) {}

  async adjustBalance(
    userId: string,
    id: string,
    body: z.infer<typeof AdjustFinancingBalanceApiSchema>,
    context: FinancingContext,
  ): Promise<FinancingDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const state = await this.adjustFinancingBalanceUseCase.execute({
      ...body,
      ...context,
      accessibleOwners,
      id,
      userId,
    });

    return toFinancingDetail(state, context.today);
  }

  async amortize(
    userId: string,
    id: string,
    body: z.infer<typeof AmortizeFinancingApiSchema>,
    context: FinancingContext,
  ): Promise<{ financing: FinancingDetailApi; transactionId: string }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const result = await this.amortizeFinancingUseCase.execute({
      ...body,
      ...context,
      accessibleOwners,
      id,
      userId,
    });

    return {
      financing: toFinancingDetail(result.state, context.today),
      transactionId: result.transactionId,
    };
  }

  async changeTerm(
    userId: string,
    id: string,
    body: z.infer<typeof ChangeFinancingTermApiSchema>,
    context: FinancingContext,
  ): Promise<FinancingDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const state = await this.changeFinancingTermUseCase.execute({
      ...body,
      ...context,
      accessibleOwners,
      id,
      userId,
    });

    return toFinancingDetail(state, context.today);
  }

  async create(
    userId: string,
    body: CreateFinancingApi,
    context: FinancingContext,
  ): Promise<FinancingDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const state = await this.createFinancingUseCase.execute({
      ...body,
      ...context,
      accessibleOwners,
      userId,
    });

    return toFinancingDetail(state, context.today);
  }

  async delete(userId: string, id: string, context: FinancingContext): Promise<void> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    await this.deleteFinancingUseCase.execute({ accessibleOwners, id, today: context.today });
  }

  async deleteEvent(
    userId: string,
    id: string,
    eventId: string,
    context: FinancingContext,
  ): Promise<FinancingDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const state = await this.deleteFinancingEventUseCase.execute({
      ...context,
      accessibleOwners,
      eventId,
      id,
    });

    return toFinancingDetail(state, context.today);
  }

  async findAll(
    userId: string,
    query: { ownerIds?: string[]; status?: 'ACTIVE' | 'PAID_OFF' },
    context: FinancingContext,
  ): Promise<{
    items: FinancingSummaryApi[];
    totals: { balance: number; interestPaidYear: number; nextInstallments: number };
  }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const list = await this.getFinancingsUseCase.execute({
      accessibleOwners,
      ownerIds: query.ownerIds,
      status: query.status,
      today: context.today,
    });

    return {
      items: list.states.map((state) => toFinancingSummary(state, context.today)),
      totals: list.totals,
    };
  }

  async findById(
    userId: string,
    id: string,
    context: FinancingContext,
  ): Promise<{
    financing: FinancingDetailApi;
    history: FinancingHistoryPageApi;
    schedule: ScheduleRowApi[];
  }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const detail = await this.getFinancingUseCase.execute({
      accessibleOwners,
      id,
      today: context.today,
    });

    return {
      financing: toFinancingDetail(detail.state, context.today),
      history: detail.history,
      schedule: toScheduleRows(detail.state),
    };
  }

  async history(
    userId: string,
    id: string,
    cursor: string | undefined,
    context: FinancingContext,
  ): Promise<FinancingHistoryPageApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return this.getFinancingHistoryUseCase.execute({
      accessibleOwners,
      cursor,
      id,
      today: context.today,
    });
  }

  async preview(userId: string, body: CreateFinancingApi, context: FinancingContext) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return this.previewFinancingUseCase.execute({
      ...body,
      accessibleOwners,
      today: context.today,
    });
  }

  async simulate(
    userId: string,
    id: string,
    body: z.infer<typeof SimulateFinancingApiSchema>,
    context: FinancingContext,
  ) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return this.simulateFinancingUseCase.execute({
      ...body,
      accessibleOwners,
      id,
      today: context.today,
    });
  }

  async update(
    userId: string,
    id: string,
    body: z.infer<typeof UpdateFinancingApiSchema>,
    context: FinancingContext,
  ): Promise<FinancingDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const state = await this.updateFinancingUseCase.execute({
      ...body,
      ...context,
      accessibleOwners,
      id,
      userId,
    });

    return toFinancingDetail(state, context.today);
  }
}

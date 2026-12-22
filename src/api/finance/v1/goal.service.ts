import { Injectable } from '@nestjs/common';

import {
  CreateGoalApi,
  GoalDetailApi,
  GoalSummaryApi,
  PreviewGoalApi,
  UpdateGoalApi,
} from '@api/finance/v1/dto/goal.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { toGoalDetail, toGoalSummary } from '@api/finance/v1/goal-output';
import { saoPauloToday } from '@finance/application/service/SaoPauloToday';
import { CreateGoalUseCase } from '@finance/application/use-case/CreateGoalUseCase';
import { DeleteGoalUseCase } from '@finance/application/use-case/DeleteGoalUseCase';
import { GetAccountFavoriteUseCase } from '@finance/application/use-case/GetAccountFavoriteUseCase';
import { GetGoalsUseCase, GoalTotals } from '@finance/application/use-case/GetGoalsUseCase';
import { GetGoalUseCase } from '@finance/application/use-case/GetGoalUseCase';
import { PreviewGoalUseCase } from '@finance/application/use-case/PreviewGoalUseCase';
import { UpdateGoalUseCase } from '@finance/application/use-case/UpdateGoalUseCase';
import { GoalTripCard } from '@finance/domain/repository';

// Spec 168 §7: aggregates the goal use cases into the response shapes of the API. The day is São Paulo's and the
// language of a new item is pt-BR (goal routes take no `today` or `locale`).
@Injectable()
export class GoalService {
  constructor(
    private readonly createGoalUseCase: CreateGoalUseCase,
    private readonly deleteGoalUseCase: DeleteGoalUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getAccountFavoriteUseCase: GetAccountFavoriteUseCase,
    private readonly getGoalUseCase: GetGoalUseCase,
    private readonly getGoalsUseCase: GetGoalsUseCase,
    private readonly previewGoalUseCase: PreviewGoalUseCase,
    private readonly updateGoalUseCase: UpdateGoalUseCase,
  ) {}

  async create(userId: string, body: CreateGoalApi): Promise<GoalDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const today = saoPauloToday();
    const created = await this.createGoalUseCase.execute({
      ...body,
      accessibleOwners,
      favoriteAccountId: await this.getAccountFavoriteUseCase.execute({ userId }),
      today,
      userId,
    });

    return this.detail(accessibleOwners, created.goal.id, today);
  }

  async delete(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    await this.deleteGoalUseCase.execute({ accessibleOwners, id, today: saoPauloToday() });
  }

  private async detail(
    accessibleOwners: Awaited<ReturnType<FinanceAccessService['resolve']>>,
    id: string,
    today: string,
  ): Promise<GoalDetailApi> {
    const detail = await this.getGoalUseCase.execute({ accessibleOwners, id, today });

    return toGoalDetail(detail.view, detail.overlaps);
  }

  async findAll(
    userId: string,
    query: { ownerIds?: string[]; status?: 'ACTIVE' | 'ARCHIVED' },
  ): Promise<{ items: GoalSummaryApi[]; totals: GoalTotals; tripGoals: GoalTripCard[] }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const list = await this.getGoalsUseCase.execute({
      accessibleOwners,
      ownerIds: query.ownerIds,
      status: query.status,
      today: saoPauloToday(),
    });

    return {
      items: list.views.map(toGoalSummary),
      totals: list.totals,
      tripGoals: list.tripGoals,
    };
  }

  async findById(userId: string, id: string) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const detail = await this.getGoalUseCase.execute({
      accessibleOwners,
      id,
      today: saoPauloToday(),
    });

    return {
      goal: toGoalDetail(detail.view, detail.overlaps),
      months: detail.months,
      plan: detail.plan,
    };
  }

  async preview(userId: string, body: PreviewGoalApi) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return this.previewGoalUseCase.execute({ ...body, accessibleOwners, today: saoPauloToday() });
  }

  async update(userId: string, id: string, body: UpdateGoalApi): Promise<GoalDetailApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const today = saoPauloToday();

    await this.updateGoalUseCase.execute({ ...body, accessibleOwners, id, today, userId });

    return this.detail(accessibleOwners, id, today);
  }
}

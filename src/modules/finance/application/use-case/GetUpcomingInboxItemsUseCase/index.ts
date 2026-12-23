import { Inject, Optional } from '@nestjs/common';

import {
  GetUpcomingInboxItemsInput,
  GetUpcomingInboxItemsSchema,
} from '@finance/application/dto/GetUpcomingInboxItems';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { destinationOf, GoalStateService, GoalView } from '@finance/application/service/GoalState';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { narrowOwners, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxStatus } from '@finance/domain/enum';
import {
  IFinanceFinancingRepository,
  IFinanceGoalRepository,
  IFinanceInboxRepository,
  IFinanceRecurrenceRepository,
  IReinvestmentSettingsRepository,
  IReinvestmentTotalsSource,
  REINVESTMENT_TOTALS_SOURCE,
} from '@finance/domain/repository';
import {
  buildOrigins,
  buildTotals,
  horizonMonths,
  OriginInfo,
  originKey,
  sortItems,
  UpcomingCurrent,
  UpcomingItem,
  UpcomingOrigin,
  UpcomingSource,
  UpcomingTotals,
} from '@finance/domain/service/UpcomingInbox';
import {
  financingUpcoming,
  goalUpcoming,
  reinvestmentUpcoming,
  transferOccurrencesByMonth,
} from '@finance/domain/service/UpcomingOrigins';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface UpcomingInboxResult {
  // Months in `YYYY-MM`: the first and the last of the horizon.
  from: string;
  fxMissingCount: number;
  items: UpcomingItem[];
  origins: UpcomingOrigin[];
  to: string;
  totals: UpcomingTotals;
}

interface Collected {
  currents: Map<string, UpcomingCurrent>;
  fxMissingCount: number;
  items: UpcomingItem[];
  origins: OriginInfo[];
}

// Spec 172: the upcoming "To record" items of the 12 months after the current one for every active financing, goal
// and enabled reinvestment, computed from the 167 schedule, the 168 plan and the planned incomes. Reads only: no
// `syncState`, no stored item. The number of queries does not depend on the number of origins.
interface Context {
  currentMonth: string;
  horizon: string[];
  locale: 'en-US' | 'pt-BR';
  today: string;
}

export class GetUpcomingInboxItemsUseCase implements UseCaseWithParams<
  GetUpcomingInboxItemsInput,
  UpcomingInboxResult
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
    @Inject('IReinvestmentSettingsRepository')
    private readonly settingsRepository: IReinvestmentSettingsRepository,
    @Inject(FinancingStateService) private readonly financingState: FinancingStateService,
    @Inject(GoalStateService) private readonly goalState: GoalStateService,
    @Optional()
    @Inject(REINVESTMENT_TOTALS_SOURCE)
    private readonly totalsSource?: IReinvestmentTotalsSource,
  ) {}

  private async collectFinancings(
    collected: Collected,
    financings: FinancingEntity[],
    context: Context,
  ): Promise<void> {
    const states = await this.financingState.load(financings, context.today);

    for (const state of states) {
      const { financing } = state;

      collected.origins.push({
        color: financing.color,
        estimated: false,
        icon: financing.icon,
        name: financing.name,
        originId: financing.id,
        ownerId: financing.ownerId,
        source: 'FINANCING',
      });
      collected.currents.set(
        originKey('FINANCING', financing.id),
        currentOf(state.item, context.currentMonth),
      );
      collected.items.push(
        ...financingUpcoming({
          currentMonth: context.currentMonth,
          financing,
          horizon: context.horizon,
          locale: context.locale,
          schedule: state.schedule,
        }),
      );
    }
  }

  private async collectGoals(
    collected: Collected,
    owners: OwnerAccess[],
    goals: GoalEntity[],
    context: Context,
  ): Promise<void> {
    if (goals.length === 0) {
      return;
    }

    const accountIds = [
      ...new Set(
        goals.flatMap((goal) =>
          goal.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
        ),
      ),
    ];
    const [views, series] = await Promise.all([
      this.goalState.load(goals, context.today),
      this.recurrenceRepository.findActiveTransferSeriesInto(owners, accountIds),
    ]);

    for (const view of views) {
      const { goal } = view;
      const sourceAccounts = new Set(
        goal.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
      );

      collected.origins.push({
        color: goal.color,
        estimated: false,
        icon: goal.icon,
        name: goal.name,
        originId: goal.id,
        ownerId: goal.ownerId,
        source: 'GOAL',
      });
      collected.currents.set(
        originKey('GOAL', goal.id),
        currentOf(view.item, context.currentMonth),
      );
      collected.items.push(
        ...goalUpcoming({
          destination: destinationOf(goal),
          goal,
          horizon: context.horizon,
          locale: context.locale,
          transferByMonth: transferOccurrencesByMonth(series, sourceAccounts, context.horizon),
          view: viewOf(view, context.currentMonth),
        }),
      );
    }
  }

  private async collectReinvestments(
    collected: Collected,
    owners: OwnerAccess[],
    settings: InvestmentReinvestmentSettingsEntity[],
    context: Context,
  ): Promise<void> {
    if (settings.length === 0) {
      return;
    }

    const [totals, stored] = await Promise.all([
      Promise.all(
        settings.map(async (setting) =>
          this.totalsSource
            ? this.totalsSource.getPlannedTotals({
                months: context.horizon,
                owner: setting.owner,
                ownerId: setting.ownerId,
                today: context.today,
              })
            : Promise.resolve([]),
        ),
      ),
      this.inboxRepository.findReinvestmentItems(
        owners.filter((owner) =>
          settings.some(
            (setting) => setting.ownerId === owner.ownerId && setting.owner === owner.owner,
          ),
        ),
        `${context.currentMonth}-01`,
      ),
    ]);

    settings.forEach((setting, index) => {
      const planned = new Map(totals[index].map((total) => [total.month, total.totalCents]));

      collected.fxMissingCount += totals[index].reduce(
        (sum, total) => sum + total.missingFxCount,
        0,
      );
      collected.origins.push({
        color: null,
        estimated: true,
        icon: null,
        name: null,
        originId: setting.ownerId,
        ownerId: setting.ownerId,
        source: 'REINVESTMENT',
      });
      collected.currents.set(
        originKey('REINVESTMENT', setting.ownerId),
        currentOfMany(
          stored.filter((item) => item.ownerId === setting.ownerId),
          context.currentMonth,
        ),
      );
      collected.items.push(
        ...reinvestmentUpcoming({
          horizon: context.horizon,
          locale: context.locale,
          plannedByMonth: planned,
          settings: setting,
        }),
      );
    });
  }

  async execute(params: GetUpcomingInboxItemsInput): Promise<UpcomingInboxResult> {
    const input = validate(GetUpcomingInboxItemsSchema, params);
    const horizon = horizonMonths(input.today, input.months);
    const currentMonth = input.today.slice(0, 7);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);
    const collected: Collected = {
      currents: new Map(),
      fxMissingCount: 0,
      items: [],
      origins: [],
    };
    function wants(source: UpcomingSource) {
      return !input.source || input.source === source;
    }
    function unfiltered(source: UpcomingSource, id: string) {
      return wants(source) && (input.originId === undefined || input.originId === id);
    }

    if (owners.length > 0) {
      const [financings, goals, settings] = await Promise.all([
        wants('FINANCING') ? this.financingRepository.findFinancingsByOwners(owners) : [],
        wants('GOAL') ? this.goalRepository.findGoalsByOwners(owners, 'ACTIVE') : [],
        wants('REINVESTMENT') ? this.settingsRepository.findSettingsByOwners(owners) : [],
      ]);
      const context = { currentMonth, horizon, locale: input.locale, today: input.today };

      await this.collectFinancings(
        collected,
        financings.filter(
          (financing) => financing.archivedAt === null && unfiltered('FINANCING', financing.id),
        ),
        context,
      );
      await this.collectGoals(
        collected,
        owners,
        goals.filter((goal) => goal.archivedAt === null && unfiltered('GOAL', goal.id)),
        context,
      );
      await this.collectReinvestments(
        collected,
        owners,
        settings.filter(
          (setting) => setting.enabled && unfiltered('REINVESTMENT', setting.ownerId),
        ),
        context,
      );
    }

    const items = sortItems(collected.items);

    return {
      from: horizon[0],
      fxMissingCount: collected.fxMissingCount,
      items,
      origins: buildOrigins(items, collected.origins, collected.currents, currentMonth),
      to: horizon[horizon.length - 1],
      totals: buildTotals(items),
    };
  }
}

function currentOf(item: FinanceInboxItemEntity | undefined, month: string): UpcomingCurrent {
  return currentOfMany(item ? [item] : [], month);
}
// OPEN wins over RECORDED over DISCARDED; the id is the open item's.
function currentOfMany(items: FinanceInboxItemEntity[], month: string): UpcomingCurrent {
  const open = items.find((item) => item.status === FinanceInboxStatus.OPEN);

  if (open) {
    return { inboxItemId: open.id, month, state: 'OPEN' };
  }
  if (items.some((item) => item.status === FinanceInboxStatus.RECORDED)) {
    return { inboxItemId: null, month, state: 'RECORDED' };
  }
  if (items.some((item) => item.status === FinanceInboxStatus.DISCARDED)) {
    return { inboxItemId: null, month, state: 'DISCARDED' };
  }

  return { inboxItemId: null, month, state: 'NONE' };
}
function viewOf(view: GoalView, currentMonth: string) {
  return {
    currentMonth,
    needed: view.needed,
    saved: view.saved,
    savedAtStart: view.savedAtStart,
    skipped: view.skipped,
    state: view.state,
  };
}

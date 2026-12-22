import { Inject, Injectable } from '@nestjs/common';

import { INT4_MAX } from '@finance/application/dto/FinanceCommon';
import {
  dayBefore,
  GoalFigures,
  GoalFiguresService,
  SourceFigure,
  viewSource,
} from '@finance/application/service/GoalFigures';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import GoalEntity, { GoalSourceEntity } from '@finance/domain/entity/GoalEntity';
import GoalMonthEntity from '@finance/domain/entity/GoalMonthEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { IFinanceGoalRepository, IFinanceInboxRepository } from '@finance/domain/repository';
import { addMonths } from '@finance/domain/service/FinancingSchedule';
import {
  goalItemDescription,
  GoalLocale,
  localeOfGoalDescription,
} from '@finance/domain/service/GoalMessages';
import {
  GoalState as GoalStateName,
  itemDateOf,
  leftOf,
  neededOf,
  nextItemAction,
  stateOf,
} from '@finance/domain/service/GoalPlan';
import { savedOf } from '@finance/domain/service/GoalSavings';

export interface GoalSourceView {
  accountId: null | string;
  accountType: null | string;
  archived: boolean;
  assetClass: null | string;
  assetId: null | string;
  cameIn: number;
  cap: null | number;
  counted: number;
  id: string;
  kind: GoalSourceEntity['kind'];
  mode: GoalSourceEntity['mode'];
  name: string;
  rateMissing: boolean;
  value: number;
}
// The numbers of one goal on one day (spec 168 FR 4-13), read once and shared by the list, the detail and the sync.
export interface GoalView {
  cameIn: number;
  // `YYYY-MM` of the first month the goal was fully saved ("Concluído em"), for a DONE goal.
  doneMonth?: string;
  goal: GoalEntity;
  // The GOAL item of the current month, whatever its status.
  item: FinanceInboxItemEntity | undefined;
  left: number;
  // `YYYY-MM`
  month: string;
  // The stored row of the current month (undefined until it is created).
  monthRow: GoalMonthEntity | undefined;
  // FR 9: the amount of the month (the stored one, or the one the row will hold).
  needed: number;
  // The previous month, when the goal existed at its start (FR 12 BEHIND).
  previous: { cameIn: number; needed: number } | null;
  saved: number;
  savedAtStart: number;
  skipped: boolean;
  sources: GoalSourceView[];
  state: GoalStateName;
}

export function viewsOfSources(
  goal: GoalEntity,
  figures: GoalFigures,
  days: { startDay: string; today: string },
): { figure: SourceFigure; source: GoalSourceEntity }[] {
  const accountIds = new Set(
    goal.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
  );

  return goal.sources.map((source) => ({
    figure: viewSource(source, accountIds, figures, days),
    source,
  }));
}

function figureIds(goals: GoalEntity[]) {
  const sources = goals.flatMap((goal) => goal.sources);

  return {
    accountIds: sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
    assetIds: sources.flatMap((source) => (source.assetId ? [source.assetId] : [])),
    sinceStartAccountIds: sources.flatMap((source) =>
      source.accountId && source.mode === 'SINCE_START' ? [source.accountId] : [],
    ),
  };
}
// FR 14: the destination of the monthly item is the first source in the order of the form.
export function destinationOf(goal: GoalEntity): {
  assetId: null | string;
  kind: FinanceInboxKind;
  toAccountId: null | string;
} | null {
  const first = goal.sources[0];

  if (!first) {
    return null;
  }

  return first.kind === 'ACCOUNT'
    ? { assetId: null, kind: FinanceInboxKind.TRANSFER, toAccountId: first.accountId }
    : { assetId: first.assetId, kind: FinanceInboxKind.CONTRIBUTION, toAccountId: null };
}

// Spec 168: reads the goals in a handful of queries (figures, month rows, items) and keeps the ONE item of the current
// month in step with them (FR 14-18). Never touches a DISCARDED item (a skipped month stays skipped).
@Injectable()
export class GoalStateService {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject('IFinanceInboxRepository') private readonly inboxRepository: IFinanceInboxRepository,
    private readonly figuresService: GoalFiguresService,
  ) {}

  // The row of the current month for every view that has none (a goal read before the job ran).
  async ensureRows(views: GoalView[]): Promise<void> {
    for (const view of views) {
      if (!view.monthRow && view.goal.archivedAt === null) {
        await this.goalRepository.upsertGoalMonth({
          goalId: view.goal.id,
          month: view.month,
          needed: view.needed,
          savedAtStart: view.savedAtStart,
        });
      }
    }
  }

  // `recalculate`: goals whose stored row is ignored (an edit, FR 3): `needed` follows the saved value at the end of the
  // previous month with the sources as they are now.
  async load(
    goals: GoalEntity[],
    today: string,
    recalculate: ReadonlySet<string> = new Set(),
  ): Promise<GoalView[]> {
    if (goals.length === 0) {
      return [];
    }

    const month = today.slice(0, 7);
    const monthStart = `${month}-01`;
    const startDay = dayBefore(monthStart);
    const days = { startDay, today };
    const [figures, rows, items] = await Promise.all([
      this.figuresService.load(figureIds(goals), {
        dates: [today, startDay],
        from: monthStart,
        to: today,
        today,
      }),
      this.goalRepository.findGoalMonths(
        goals.map((goal) => goal.id),
        addMonths(month, -1),
      ),
      this.inboxRepository.findGoalItems(
        goals.map((goal) => goal.id),
        monthStart,
      ),
    ]);

    return goals.map((goal) =>
      this.viewOf({
        days,
        figures,
        goal,
        item: items.find((item) => item.goalId === goal.id),
        month,
        recalculate: recalculate.has(goal.id),
        rows: rows.filter((row) => row.goalId === goal.id),
      }),
    );
  }

  // Applies FR 17 to the item of the current month. Returns the item as it is afterwards (undefined when none).
  async syncState(
    view: GoalView,
    locale?: GoalLocale,
  ): Promise<FinanceInboxItemEntity | undefined> {
    const { goal, item } = view;
    const destination = destinationOf(goal);
    const action = nextItemAction({
      archived: goal.archivedAt !== null,
      itemStatus: item?.status ?? null,
      left: view.left,
      state: view.state,
    });
    const amount = Math.min(view.left, INT4_MAX);
    const date = itemDateOf(view.month, goal.itemDay);

    if (action === 'DELETE' && item) {
      await this.inboxRepository.deleteInboxItem(item.id);

      return undefined;
    }
    if (action === 'COMPLETE' && item) {
      return this.inboxRepository.updateInboxItem(item.id, {
        recordedAt: new Date(),
        status: FinanceInboxStatus.RECORDED,
      });
    }
    if (!destination || (action !== 'CREATE' && action !== 'UPDATE' && action !== 'REOPEN')) {
      return item;
    }

    const description = goalItemDescription(
      goal.name,
      locale ?? (item ? localeOfGoalDescription(item.description) : 'pt-BR'),
    );
    const fields = {
      accountId: goal.originAccountId,
      amount,
      assetId: destination.assetId,
      date,
      description,
      kind: destination.kind,
      toAccountId: destination.toAccountId,
    };

    if (action === 'CREATE') {
      return this.inboxRepository.createInboxItem({
        ...fields,
        currency: 'BRL',
        goalId: goal.id,
        month: `${view.month}-01`,
        owner: goal.owner,
        ownerId: goal.ownerId,
        source: FinanceInboxSource.GOAL,
      });
    }
    if (!item) {
      return undefined;
    }

    const unchanged =
      action === 'UPDATE' &&
      item.accountId === fields.accountId &&
      item.amount === fields.amount &&
      item.assetId === fields.assetId &&
      item.date === fields.date &&
      item.description === fields.description &&
      item.kind === fields.kind &&
      item.toAccountId === fields.toAccountId;

    if (unchanged) {
      return item;
    }

    return this.inboxRepository.updateInboxItem(item.id, {
      ...fields,
      ...(action === 'REOPEN'
        ? { recordedAt: null, recordedBy: null, status: FinanceInboxStatus.OPEN }
        : {}),
    });
  }

  // Loads the goal, creates its month row when missing and recalculates its item. Returns the view afterwards.
  private countedAtStart(figure: SourceFigure, source: GoalSourceEntity): number {
    if (figure.rateMissing) {
      return 0;
    }

    return Math.min(
      Math.max(
        0,
        source.kind === 'ACCOUNT' && source.mode === 'SINCE_START'
          ? figure.valueStart - (source.baseline ?? 0)
          : figure.valueStart,
      ),
      source.cap ?? Number.MAX_SAFE_INTEGER,
    );
  }

  async sync(goal: GoalEntity, today: string, locale?: GoalLocale): Promise<GoalView> {
    const [view] = await this.load([goal], today);

    await this.ensureRows([view]);

    const item = await this.syncState(view, locale);

    return { ...view, item, skipped: item?.status === FinanceInboxStatus.DISCARDED };
  }

  private viewOf(input: {
    days: { startDay: string; today: string };
    figures: GoalFigures;
    goal: GoalEntity;
    item: FinanceInboxItemEntity | undefined;
    month: string;
    recalculate: boolean;
    rows: GoalMonthEntity[];
  }): GoalView {
    const { days, figures, goal, item, month, rows } = input;
    const sources = viewsOfSources(goal, figures, days);
    const counted = sources.map(({ figure }) => figure.counted);
    const saved = savedOf(counted);
    const monthRow = rows.find((row) => row.month === month);
    const stored = input.recalculate ? undefined : monthRow;
    // FR 9: at the end of the previous month; the row of the month keeps what was stored then.
    const savedAtStart =
      stored?.savedAtStart ??
      savedOf(sources.map(({ figure, source }) => this.countedAtStart(figure, source)));
    const needed =
      stored?.needed ??
      neededOf({
        deadlineMonth: goal.deadlineMonth,
        month,
        savedAtStart,
        target: goal.target,
      });
    const cameIn = sources.reduce((sum, { figure }) => sum + figure.cameIn, 0);
    const left = leftOf(needed, cameIn);
    const createdMonth = goal.createdAt.toISOString().slice(0, 7);
    const previousRow = rows.find((row) => row.month === addMonths(month, -1));
    const previous =
      previousRow && previousRow.cameIn !== null && previousRow.month > createdMonth
        ? { cameIn: previousRow.cameIn, needed: previousRow.needed }
        : null;
    const state = stateOf({
      currentMonth: month,
      deadlineMonth: goal.deadlineMonth,
      left,
      needed,
      previousMonth: previous,
      saved,
      sourcesCount: goal.sources.length,
      target: goal.target,
    });

    return {
      cameIn,
      ...(state === 'DONE' ? { doneMonth: this.doneMonthOf(goal, month, rows) } : {}),
      goal,
      item,
      left,
      month,
      monthRow,
      needed,
      previous,
      saved,
      savedAtStart,
      skipped: item?.status === FinanceInboxStatus.DISCARDED,
      sources: sources.map(({ figure, source }) => ({
        accountId: source.accountId,
        accountType: figure.accountType,
        archived: figure.archived,
        assetClass: figure.assetClass,
        assetId: source.assetId,
        cameIn: figure.cameIn,
        cap: source.cap,
        counted: figure.counted,
        id: source.id,
        kind: source.kind,
        mode: source.mode,
        name: figure.name,
        rateMissing: figure.rateMissing,
        value: figure.value,
      })),
      state,
    };
  }

  // The month a goal was first fully saved: the month before the first row that started with the target saved.
  private doneMonthOf(goal: GoalEntity, month: string, rows: GoalMonthEntity[]): string {
    const first = [...rows]
      .sort((a, b) => a.month.localeCompare(b.month))
      .find((row) => row.savedAtStart >= goal.target);

    return first ? addMonths(first.month, -1) : month;
  }
}

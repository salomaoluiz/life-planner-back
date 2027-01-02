import { Inject, Injectable } from '@nestjs/common';

import { FinanceInboxNoticeCollector } from '@api/notification/v1/collectors/FinanceInboxNoticeCollector';
import { FinanceNoticeCollector } from '@api/notification/v1/collectors/FinanceNoticeCollector';
import { InvestmentReviewNoticeCollector } from '@api/notification/v1/collectors/InvestmentReviewNoticeCollector';
import { MarketDataNoticeCollector } from '@api/notification/v1/collectors/MarketDataNoticeCollector';
import { RoutineNoticeCollector } from '@api/notification/v1/collectors/RoutineNoticeCollector';
import { RoutineReminderSource } from '@api/notification/v1/collectors/RoutineReminderSource';
import { RoutineReportNoticeCollector } from '@api/notification/v1/collectors/RoutineReportNoticeCollector';
import { RoutineTurnAlertSource } from '@api/notification/v1/collectors/RoutineTurnAlertSource';
import { StockNoticeCollector } from '@api/notification/v1/collectors/StockNoticeCollector';
import { TravelClosingSource } from '@api/notification/v1/collectors/TravelClosingSource';
import { TravelFxAlertSource } from '@api/notification/v1/collectors/TravelFxAlertSource';
import { TravelNoticeCollector } from '@api/notification/v1/collectors/TravelNoticeCollector';
import { TravelReminderSource } from '@api/notification/v1/collectors/TravelReminderSource';
import {
  INoticeCollector,
  INotificationReminderSource,
  ReminderInput,
} from '@api/notification/v1/collectors/types';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CheckExpoReceiptsUseCase } from '@notification/application/use-case/CheckExpoReceiptsUseCase';
import { CleanupNotificationsUseCase } from '@notification/application/use-case/CleanupNotificationsUseCase';
import { CreateReminderNoticesUseCase } from '@notification/application/use-case/CreateReminderNoticesUseCase';
import { CreateReportNoticesUseCase } from '@notification/application/use-case/CreateReportNoticesUseCase';
import { CreateSummaryNoticeUseCase } from '@notification/application/use-case/CreateSummaryNoticeUseCase';
import { CreateUrgentNoticesUseCase } from '@notification/application/use-case/CreateUrgentNoticesUseCase';
import { DropStaleSwapDeliveriesUseCase } from '@notification/application/use-case/DropStaleSwapDeliveriesUseCase';
import {
  DueNotificationUser,
  FindDueNotificationUsersUseCase,
} from '@notification/application/use-case/FindDueNotificationUsersUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { ResendUnconfirmedDeliveriesUseCase } from '@notification/application/use-case/ResendUnconfirmedDeliveriesUseCase';
import { SendPendingDeliveriesUseCase } from '@notification/application/use-case/SendPendingDeliveriesUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { filterItemsForUser, ownerKey } from '@notification/domain/service/NoticeFilter';
import { isInsideQuietHours, localMoment } from '@notification/domain/service/NotificationClock';
import { CleanupSwapRequestsUseCase } from '@routine/application/use-case/CleanupSwapRequestsUseCase';
import { FilterOpenSwapRequestsUseCase } from '@routine/application/use-case/FilterOpenSwapRequestsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ILogger, LogLevel } from '@shared/infra/logger/types';

const PAGE_SIZE = 200;
// FR 26 step 5: the daily cleanup runs on the first tick after 03:00 UTC.
const CLEANUP_HOUR_UTC = 3;
// Spec 157 FR 9: a reminder whose tick was missed by more than this is dropped (the summary still lists the event).
const REMINDER_WINDOW_MS = 60 * 60_000;

const SUMMARY_EXCLUDED = new Set<NotificationItemInput['type']>([
  'MARKET_DATA_SOURCE',
  'ROUTINE_ALERT',
  'ROUTINE_COMMENT',
  'ROUTINE_POINTS',
  'ROUTINE_REMINDER',
  'ROUTINE_REPORT',
  'ROUTINE_SWAP',
  'TRAVEL_BUDGET',
  'TRAVEL_DAY_EXPENSES',
  'TRAVEL_FX_ALERT',
]);
const URGENT_EXCLUDED = new Set<NotificationItemInput['type']>([
  'FINANCE_INBOX',
  'INVESTMENT_REVIEW_DUE',
  'ROUTINE_ALERT',
  'ROUTINE_COMMENT',
  'ROUTINE_DAY',
  'ROUTINE_POINTS',
  'ROUTINE_REMINDER',
  'ROUTINE_REPORT',
  'ROUTINE_SWAP',
  'TRAVEL_BOOKING',
  'TRAVEL_CLOSING',
  'TRAVEL_PREPARATION',
  'TRAVEL_STATUS',
]);

export interface TickStepResult {
  created: number;
  failedUsers: number;
  users: number;
}

type Mode = 'summary' | 'urgent';
interface Target {
  ownerNames: Record<string, string>;
  owners: Map<string, { owner: OwnerType; ownerId: string }>;
  user: DueNotificationUser;
}

// Spec 124 FR 26, 29: the six steps (spec 157 adds `reminders` before `deliveries`, spec 177 `staleSwap` right before them) of one tick (spec 131 adds `resends` between `deliveries` and `receipts`). It lives in `src/api` because it combines modules (family access, stock
// and finance collectors, the notification use cases). Every step is isolated: one failure never stops the others, and the
// first error is rethrown at the end so the scheduler reports it (job tag `notification-tick`). Logs carry counts only.
@Injectable()
export class NotificationTickService {
  private cleanedOn?: string;

  constructor(
    private readonly checkExpoReceiptsUseCase: CheckExpoReceiptsUseCase,
    private readonly cleanupNotificationsUseCase: CleanupNotificationsUseCase,
    private readonly createReminderNoticesUseCase: CreateReminderNoticesUseCase,
    private readonly createReportNoticesUseCase: CreateReportNoticesUseCase,
    private readonly createSummaryNoticeUseCase: CreateSummaryNoticeUseCase,
    private readonly createUrgentNoticesUseCase: CreateUrgentNoticesUseCase,
    private readonly cleanupSwapRequestsUseCase: CleanupSwapRequestsUseCase,
    private readonly dropStaleSwapDeliveriesUseCase: DropStaleSwapDeliveriesUseCase,
    private readonly filterOpenSwapRequestsUseCase: FilterOpenSwapRequestsUseCase,
    private readonly financeInboxNoticeCollector: FinanceInboxNoticeCollector,
    private readonly financeNoticeCollector: FinanceNoticeCollector,
    private readonly findDueNotificationUsersUseCase: FindDueNotificationUsersUseCase,
    private readonly findNotificationUsersUseCase: FindNotificationUsersUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly investmentReviewNoticeCollector: InvestmentReviewNoticeCollector,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly marketDataNoticeCollector: MarketDataNoticeCollector,
    private readonly resendUnconfirmedDeliveriesUseCase: ResendUnconfirmedDeliveriesUseCase,
    private readonly routineNoticeCollector: RoutineNoticeCollector,
    private readonly routineReminderSource: RoutineReminderSource,
    private readonly routineReportNoticeCollector: RoutineReportNoticeCollector,
    private readonly routineTurnAlertSource: RoutineTurnAlertSource,
    private readonly sendPendingDeliveriesUseCase: SendPendingDeliveriesUseCase,
    private readonly stockNoticeCollector: StockNoticeCollector,
    private readonly travelClosingSource: TravelClosingSource,
    private readonly travelFxAlertSource: TravelFxAlertSource,
    private readonly travelNoticeCollector: TravelNoticeCollector,
    private readonly travelReminderSource: TravelReminderSource,
  ) {}

  async run(now: Date): Promise<void> {
    const steps: [string, () => Promise<unknown>][] = [
      ['summaries', async () => this.runSummaries(now)],
      ['urgent', async () => this.runUrgent(now)],
      ['reminders', async () => this.runReminders(now)],
      ['staleSwap', async () => this.dropStaleSwap(now)],
      ['deliveries', async () => this.sendPendingDeliveriesUseCase.execute({ now })],
      ['resends', async () => this.resendUnconfirmedDeliveriesUseCase.execute({ now })],
      ['receipts', async () => this.checkExpoReceiptsUseCase.execute({ now })],
      ['cleanup', async () => this.cleanup(now)],
    ];
    let failure: unknown;

    for (const [step, work] of steps) {
      try {
        const result = await work();

        this.logger.log(LogLevel.INFO, 'Notification tick step done', {
          module: 'NotificationTickService',
          result,
          step,
        });
      } catch (error) {
        failure ??= error;
        this.logger.log(LogLevel.ERROR, 'Notification tick step failed', {
          error: error instanceof Error ? error.message : 'unknown',
          module: 'NotificationTickService',
          step,
        });
      }
    }

    if (failure) {
      throw failure;
    }
  }

  // `GET /notifications/summary-preview` (FR 32): the items the summary would have now for ONE user, with the same
  // collectors and rules, creating nothing. A collector failure is an error here (the caller asked for the answer).
  private async cleanup(now: Date): Promise<unknown> {
    const day = now.toISOString().slice(0, 10);

    if (now.getUTCHours() < CLEANUP_HOUR_UTC || this.cleanedOn === day) {
      return 'skipped';
    }

    const result = await this.cleanupNotificationsUseCase.execute({ now });
    // Spec 177 section 13: resolved swap requests older than 90 days go with the daily cleanup.
    const swapRequests = await this.cleanupSwapRequestsUseCase.execute({ now });

    this.cleanedOn = day;

    return { ...result, swapRequests };
  }

  // Spec 177 FR 19: the pushes that announce a swap request that is not OPEN any more are dropped before the deliveries go out.
  private async dropStaleSwap(now: Date): Promise<number> {
    return this.dropStaleSwapDeliveriesUseCase.execute({
      now,
      openIds: async (ids) => this.filterOpenSwapRequestsUseCase.execute({ ids, now }),
    });
  }

  async preview(
    preferences: NotificationPreferences,
    disabledFamilyIds: Set<string>,
    now: Date,
  ): Promise<NotificationItemInput[]> {
    const target = await this.resolveTarget({
      disabledFamilyIds,
      preferences,
      summaryDue: true,
      urgentDue: false,
    });
    const { date } = localMoment(now, preferences.timeZone);
    const collected = await this.collect(date, [target], now, 'summary', true);

    return this.itemsFor(target, collected ?? [], date);
  }

  // Spec 157 FR 4-12: timed reminders. The source names the users that may have one, their preferences are read in ONE
  // go, and each reminder is created once (dedupe key) when its fire instant is inside (now - 60 min, now]; a reminder
  // moved earlier by the quiet hours is created at once even when its instant is older (FR 10).
  private reminderDue(reminder: ReminderInput, target: Target, now: Date): boolean {
    const { item } = reminder;
    const fire = reminder.fireAt.getTime();
    const type = item.type;
    // Spec 180 decision 4: only an item with an event ahead of its fire (travel) must still be in the future; a routine
    // reminder fires AT its time and carries no `eventAt`.
    const eventAt =
      item.snapshot.eventAt === undefined ? undefined : Date.parse(item.snapshot.eventAt);

    return (
      (eventAt === undefined || eventAt > now.getTime()) &&
      fire <= now.getTime() &&
      (reminder.anticipated || fire > now.getTime() - REMINDER_WINDOW_MS) &&
      !target.user.preferences.disabledTypes.includes(type) &&
      target.owners.has(ownerKey(item.owner, item.ownerId))
    );
  }

  // Spec 180: the sources are a list (travel, routines); each is isolated, so one failing never hides the reminders of the
  // other, and the first failure is rethrown once the step is done.
  async runReminders(now: Date): Promise<TickStepResult> {
    const result: TickStepResult = { created: 0, failedUsers: 0, users: 0 };
    const sources: INotificationReminderSource[] = [
      this.travelReminderSource,
      this.routineReminderSource,
    ];
    let failure: unknown;
    const guarded = async <T>(work: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await work();
      } catch (error) {
        failure ??= error;
        this.logger.log(LogLevel.ERROR, 'Notification reminder source failed', {
          error: error instanceof Error ? error.message : 'unknown',
          module: 'NotificationTickService',
        });

        return fallback;
      }
    };
    const ids = new Set<string>();

    for (const source of sources) {
      for (const id of await guarded(async () => source.candidateUserIds(now), [])) {
        ids.add(id);
      }
    }

    const candidates = [...ids];

    for (let from = 0; from < candidates.length; from += PAGE_SIZE) {
      const users = await this.findNotificationUsersUseCase.execute({
        userIds: candidates.slice(from, from + PAGE_SIZE),
      });
      const reminderUsers = users.map(({ preferences }) => ({
        locale: preferences.locale,
        quietEndMinute: preferences.quietEndMinute,
        quietStartMinute: preferences.quietStartMinute,
        timeZone: preferences.timeZone,
        userId: preferences.userId,
      }));
      const reminders: ReminderInput[] = [];

      for (const source of sources) {
        reminders.push(...(await guarded(async () => source.remind(reminderUsers, now), [])));
      }

      const byUser = new Map<string, ReminderInput[]>();

      for (const reminder of reminders) {
        byUser.set(reminder.userId, [...(byUser.get(reminder.userId) ?? []), reminder]);
      }

      for (const user of users) {
        const own = byUser.get(user.preferences.userId) ?? [];

        if (own.length === 0) {
          continue;
        }

        result.users += 1;

        try {
          const target = await this.resolveTarget({ ...user, summaryDue: false, urgentDue: false });

          result.created += await this.createReminderNoticesUseCase.execute({
            now,
            preferences: user.preferences,
            reminders: own
              .filter((reminder) => this.reminderDue(reminder, target, now))
              .map((reminder) => reminder.item),
          });
        } catch (error) {
          result.failedUsers += 1;
          this.logger.log(LogLevel.ERROR, 'Notification reminder failed', {
            error: error instanceof Error ? error.message : 'unknown',
            module: 'NotificationTickService',
          });
        }
      }
    }

    if (failure) {
      throw failure;
    }

    return result;
  }

  async runSummaries(now: Date): Promise<TickStepResult> {
    return this.process(now, 'summary');
  }

  async runUrgent(now: Date): Promise<TickStepResult> {
    return this.process(now, 'urgent');
  }

  // Pages of due users: owners are resolved per user, then each module is read ONCE per local date for the union of the
  // page's owners (users that share a family reuse the family's rows); the rest is in-memory filtering per user.
  private async process(now: Date, mode: Mode): Promise<TickStepResult> {
    const result: TickStepResult = { created: 0, failedUsers: 0, users: 0 };
    let afterUserId: string | undefined;

    for (;;) {
      const page = await this.findDueNotificationUsersUseCase.execute({
        afterUserId,
        limit: PAGE_SIZE,
        now,
      });
      const due = page.users.filter((user) =>
        mode === 'summary' ? user.summaryDue : user.urgentDue && !user.summaryDue,
      );

      await this.processPage(now, mode, due, result);

      if (!page.hasMore) {
        return result;
      }
      afterUserId = page.lastUserId;
    }
  }

  private async processPage(
    now: Date,
    mode: Mode,
    due: DueNotificationUser[],
    result: TickStepResult,
  ): Promise<void> {
    const targets = new Map<string, Target>();
    const byDate = new Map<string, Target[]>();

    for (const user of due) {
      const target = await this.resolveTarget(user);
      const { date } = localMoment(now, user.preferences.timeZone);

      targets.set(user.preferences.userId, target);
      byDate.set(date, [...(byDate.get(date) ?? []), target]);
    }

    for (const [localDate, group] of byDate) {
      const collected = await this.collect(localDate, group, now, mode);
      const alerts =
        mode === 'summary' && collected ? await this.turnAlerts(localDate, group, now) : undefined;

      for (const target of group) {
        result.users += 1;

        if (!collected) {
          result.failedUsers += 1;
          continue;
        }

        try {
          result.created += await this.notify(mode, target, collected, localDate, now);
          result.created += await this.notifyTurnAlerts(
            target,
            alerts?.get(target.user.preferences.userId) ?? [],
            now,
          );
        } catch (error) {
          result.failedUsers += 1;
          this.logger.log(LogLevel.ERROR, 'Notification user failed', {
            error: error instanceof Error ? error.message : 'unknown',
            module: 'NotificationTickService',
          });
        }
      }
    }
  }

  // Spec 180 FR 16: the turn alerts of the families of the page, read once per (page, local date); a failure leaves the page
  // without alerts this time (they are an extra of the summary step; the next summary day sends them, the dedupe key keeps them once).
  private async turnAlerts(
    localDate: string,
    group: Target[],
    now: Date,
  ): Promise<Map<string, NotificationItemInput[]> | undefined> {
    try {
      return await this.routineTurnAlertSource.alertsFor({
        localDate,
        now,
        targets: group.map((target) => ({
          disabledTypes: target.user.preferences.disabledTypes,
          owners: [...target.owners.values()],
          userId: target.user.preferences.userId,
        })),
      });
    } catch (error) {
      this.logger.log(LogLevel.ERROR, 'Notification turn alerts failed', {
        error: error instanceof Error ? error.message : 'unknown',
        module: 'NotificationTickService',
      });

      return undefined;
    }
  }

  // The alerts of one user go out right after their summary: pushed at once (the summary time is never inside quiet hours).
  private async notifyTurnAlerts(
    target: Target,
    alerts: NotificationItemInput[],
    now: Date,
  ): Promise<number> {
    if (alerts.length === 0) {
      return 0;
    }

    return this.createReminderNoticesUseCase.execute({
      now,
      preferences: target.user.preferences,
      reminders: alerts,
    });
  }

  private async resolveTarget(user: DueNotificationUser): Promise<Target> {
    const families = await this.getUserFamilyAccessUseCase.execute(user.preferences.userId);
    const active = families.filter(
      (family) => !family.archived && !user.disabledFamilyIds.has(family.familyId),
    );
    const owners = new Map<string, { owner: OwnerType; ownerId: string }>([
      [
        ownerKey(OwnerType.USER, user.preferences.userId),
        { owner: OwnerType.USER, ownerId: user.preferences.userId },
      ],
    ]);

    for (const family of active) {
      owners.set(ownerKey(OwnerType.FAMILY, family.familyId), {
        owner: OwnerType.FAMILY,
        ownerId: family.familyId,
      });
    }

    return {
      ownerNames: Object.fromEntries(active.map((family) => [family.familyId, family.name])),
      owners,
      user,
    };
  }

  // One read per module for the union of the owners of every user of this local date; `undefined` = a module failed and
  // those users wait for the next tick.
  private async collect(
    localDate: string,
    group: Target[],
    now: Date,
    mode: Mode,
    rethrow = false,
  ): Promise<NotificationItemInput[] | undefined> {
    const owners = new Map<string, { owner: OwnerType; ownerId: string }>();
    const ownerNames: Record<string, string> = {};

    for (const target of group) {
      target.owners.forEach((owner, key) => owners.set(key, owner));
      Object.assign(ownerNames, target.ownerNames);
    }

    const request = {
      disabledTypesByUser: Object.fromEntries(
        group.map((target) => [
          target.user.preferences.userId,
          target.user.preferences.disabledTypes,
        ]),
      ),
      localDate,
      locales: Object.fromEntries(
        group.map((target) => [target.user.preferences.userId, target.user.preferences.locale]),
      ),
      localMinutes: Object.fromEntries(
        group.map((target) => [
          target.user.preferences.userId,
          localMoment(now, target.user.preferences.timeZone).minute,
        ]),
      ),
      mode,
      now,
      ownerNames,
      owners: [...owners.values()],
      ownersByUser: Object.fromEntries(
        group.map((target) => [target.user.preferences.userId, [...target.owners.values()]]),
      ),
      timeZones: Object.fromEntries(
        group.map((target) => [target.user.preferences.userId, target.user.preferences.timeZone]),
      ),
      userIds: group.map((target) => target.user.preferences.userId),
    };
    const collectors: INoticeCollector[] = [
      this.stockNoticeCollector,
      this.financeInboxNoticeCollector,
      this.financeNoticeCollector,
      this.marketDataNoticeCollector,
      this.investmentReviewNoticeCollector,
      this.travelNoticeCollector,
      this.travelFxAlertSource,
      this.travelClosingSource,
      this.routineNoticeCollector,
      this.routineReportNoticeCollector,
    ];

    try {
      const lists = await Promise.all(
        collectors.map(async (collector) => collector.collect(request)),
      );

      return lists.flat();
    } catch (error) {
      if (rethrow) {
        throw error;
      }

      this.logger.log(LogLevel.ERROR, 'Notification collector failed', {
        error: error instanceof Error ? error.message : 'unknown',
        module: 'NotificationTickService',
      });

      return undefined;
    }
  }

  // The collected rows narrowed to ONE user: owners, enabled types and lead days (FR 2, 10, 36).
  private itemsFor(
    target: Target,
    collected: NotificationItemInput[],
    localDate: string,
  ): NotificationItemInput[] {
    const { preferences } = target.user;

    return filterItemsForUser(collected, {
      allowedOwnerKeys: new Set(target.owners.keys()),
      disabledTypes: preferences.disabledTypes,
      leadDays: {
        FINANCE_BILL_DUE: preferences.billLeadDays,
        FINANCE_INVOICE_DUE: preferences.invoiceLeadDays,
      },
      localDate,
      userId: preferences.userId,
    });
  }

  private async notify(
    mode: Mode,
    target: Target,
    collected: NotificationItemInput[],
    localDate: string,
    now: Date,
  ): Promise<number> {
    const { preferences } = target.user;
    const items = this.itemsFor(target, collected, localDate);

    if (mode === 'summary') {
      // Spec 183: the report push is a notice of its own per owner (before the summary, so a retry never loses it: the dedupe key
      // keeps it once).
      const reports = await this.createReportNoticesUseCase.execute({
        items: items.filter((item) => item.type === 'ROUTINE_REPORT'),
        now,
        preferences,
      });
      // Spec 132: a data-source warning is an urgent notice of its own, never a line of the daily summary.
      const notice = await this.createSummaryNoticeUseCase.execute({
        items: items.filter((item) => !SUMMARY_EXCLUDED.has(item.type)),
        now,
        preferences,
      });

      return reports + (notice ? 1 : 0);
    }

    // Spec 141, 157: the review reminder and the travel lines live in the daily summary only; the daily expenses notice is
    // skipped when its 20:00 falls inside the quiet hours (FR 16).
    const { minute } = localMoment(now, preferences.timeZone);
    const quiet = isInsideQuietHours(
      minute,
      preferences.quietStartMinute,
      preferences.quietEndMinute,
    );

    return this.createUrgentNoticesUseCase.execute({
      candidates: items.filter(
        (item) =>
          !URGENT_EXCLUDED.has(item.type) && !(quiet && item.type === 'TRAVEL_DAY_EXPENSES'),
      ),
      now,
      preferences,
    });
  }
}

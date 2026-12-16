import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { localMoment } from '@notification/domain/service/NotificationClock';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindActiveFxAlertsUseCase } from '@travel/application/use-case/FindActiveFxAlertsUseCase';
import { MarkFxAlertSentUseCase } from '@travel/application/use-case/MarkFxAlertSentUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { tripPath } from '@travel/domain/service/TripNoticeItems';
import { planProgress } from '@travel/domain/service/TripWalletMath';

const SAO_PAULO = 'America/Sao_Paulo';
// The 104 FX job stores USD-BRL on its own; every other pair of an active alert is fetched here.
const JOB_PAIR = 'USD';
const SYSTEM_USER = 'system:fx-alert';

// Spec 162 FR 17: the rate alert of a trip currency plan, an URGENT travel notice. Reads the active alerts in ONE
// query, makes sure each pair other than USD-BRL has today's stored rate (AwesomeAPI, PTAX fallback, counted in
// `market_data_usage` like any other read), and notifies the member travelers who did not mute the trip once per São
// Paulo day while the stored rate is at or below the alert and the plan still has something left to buy.
@Injectable()
export class TravelFxAlertSource implements INoticeCollector {
  constructor(
    private readonly findActiveFxAlertsUseCase: FindActiveFxAlertsUseCase,
    private readonly markFxAlertSentUseCase: MarkFxAlertSentUseCase,
    private readonly getFxRateForDateUseCase: GetFxRateForDateUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
  ) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    if (request.mode !== 'urgent' || !request.userIds || request.userIds.length === 0) {
      return [];
    }

    const today = localMoment(new Date(), SAO_PAULO).date;
    const alerts = (await this.findActiveFxAlertsUseCase.execute({ today })).filter(
      (alert) =>
        alert.alertLastSentOn !== today &&
        alert.userIds.some((id) => request.userIds?.includes(id)),
    );

    if (alerts.length === 0) {
      return [];
    }

    const currencies = [...new Set(alerts.map((alert) => alert.currency))];

    for (const currency of currencies.filter((code) => code !== JOB_PAIR)) {
      try {
        await this.getFxRateForDateUseCase.execute({
          currency,
          date: today,
          today,
          userId: SYSTEM_USER,
        });
      } catch {
        // A failing provider leaves the stored rate as it is; the alert simply waits for the next tick.
      }
    }

    const rates = await this.getFxRatesOnOrBeforeUseCase.execute({
      needs: currencies.map((currency) => ({ currency, date: today })),
    });
    const items: NotificationItemInput[] = [];

    for (const alert of alerts) {
      const rate = rates.find((entry) => entry.currency === alert.currency)?.rate;

      if (!rate || Number(rate) > Number(alert.alertRate)) {
        continue;
      }

      const recipients = alert.userIds.filter((id) => request.userIds?.includes(id));
      const left = await this.leftOf(alert, recipients[0], today);

      if (left === null || left <= 0) {
        continue;
      }

      items.push({
        dueDate: request.localDate,
        module: 'TRAVEL',
        owner: alert.owner as OwnerType,
        ownerId: alert.ownerId,
        route: tripPath(alert.tripId),
        snapshot: {
          currency: alert.currency,
          description: alert.tripName,
          left: `${alert.currency} ${left / minorUnitFactor(alert.currency)}`,
          rate,
          tripId: alert.tripId,
          tripName: alert.tripName,
        },
        sourceId: alert.tripId,
        state: 'DUE_TODAY',
        type: 'TRAVEL_FX_ALERT',
        userIds: recipients,
      });
      await this.markFxAlertSentUseCase.execute({ day: today, tripId: alert.tripId });
    }

    return items;
  }

  // What is left of the plan from the point of view of the first recipient (the wallets the person reads).
  private async accessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  private async leftOf(
    alert: {
      currency: string;
      ownerId: string;
      startDate: string;
      targetAmount: number;
      tripId: string;
    },
    userId: string,
    today: string,
  ): Promise<null | number> {
    try {
      const accessibleOwners = await this.accessibleOwners(userId);
      const figures = await this.tripWalletValuationService.figures(
        accessibleOwners,
        { currency: alert.currency, id: alert.tripId, startDate: alert.startDate },
        today,
      );

      return planProgress({
        bought: (figures?.purchases ?? []).reduce((sum, item) => sum + (item.received ?? 0), 0),
        factor: minorUnitFactor(alert.currency),
        plan: alert.targetAmount,
        startDate: alert.startDate,
        today,
      }).left;
    } catch {
      return null;
    }
  }
}

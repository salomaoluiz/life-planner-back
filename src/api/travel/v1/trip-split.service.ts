import { Injectable, NotFoundException } from '@nestjs/common';

import {
  BulkSharesBody,
  CreateGuestExpenseBody,
  SetShareBody,
  SplitApiType,
  SplitItemApiType,
  SplitItemsApiType,
  UpdateGuestExpenseBody,
} from '@api/travel/v1/dto/split.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAllowedBudgetCategoriesUseCase } from '@finance/application/use-case/GetAllowedBudgetCategoriesUseCase';
import { GetTripShareTargetsUseCase } from '@finance/application/use-case/GetTripShareTargetsUseCase';
import { computeValue } from '@finance/domain/service/LocalAmount';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { SplitFinanceInput } from '@travel/application/dto/Split';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { BulkTripSharesUseCase } from '@travel/application/use-case/BulkTripSharesUseCase';
import { CreateGuestExpenseUseCase } from '@travel/application/use-case/CreateGuestExpenseUseCase';
import { DeleteGuestExpenseUseCase } from '@travel/application/use-case/DeleteGuestExpenseUseCase';
import { DeleteTripShareUseCase } from '@travel/application/use-case/DeleteTripShareUseCase';
import { GetGuestExpenseUseCase } from '@travel/application/use-case/GetGuestExpenseUseCase';
import {
  GetTripSplitUseCase,
  TripSplitResult,
} from '@travel/application/use-case/GetTripSplitUseCase';
import { SetTripShareUseCase } from '@travel/application/use-case/SetTripShareUseCase';
import { SetTripSplitGroupsUseCase } from '@travel/application/use-case/SetTripSplitGroupsUseCase';
import { SetTripSplitSettingsUseCase } from '@travel/application/use-case/SetTripSplitSettingsUseCase';
import { UpdateGuestExpenseUseCase } from '@travel/application/use-case/UpdateGuestExpenseUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { SharePersonEntity, ShareTargetRef } from '@travel/domain/entity/TripSplitEntity';
import {
  SPLIT_ITEMS_PAGE,
  TripShareDefaultRule,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';
import { SplitItem } from '@travel/domain/service/TripSplitView';

type Body = Record<string, unknown>;
type PersonBody = { amount?: number; travelerId: string; weight?: number };

export function toItemOutput(item: SplitItem): SplitItemApiType {
  return {
    amountBrl: item.amountBrl,
    amountsAdjusted: item.amountsAdjusted,
    categoryId: item.categoryId,
    date: item.date,
    description: item.description,
    estimated: item.estimated,
    mode: item.mode,
    ourShare: item.ourShare,
    parts: item.parts,
    payer: item.payer,
    people: item.people,
    projected: item.projected,
    state: item.state,
    target: item.target,
    ...(item.guest
      ? {
          amount: item.guest.amount,
          currency: item.guest.currency,
          fxRate: item.guest.fxRate,
          paidByTravelerId: item.guest.paidByTravelerId,
        }
      : {}),
  };
}
export function toSplitOutput(result: TripSplitResult, summary: boolean): SplitApiType {
  const { context, view } = result;

  if (!view) {
    return { available: false, enabled: context.settings.enabled };
  }

  const settled = new Map((result.settlement?.groups ?? []).map((group) => [group.key, group]));
  const balances = new Map(view.balance.groups.map((group) => [group.key, group]));

  return {
    available: true,
    counts: view.counts,
    defaultRule: context.settings.defaultRule,
    enabled: context.settings.enabled,
    groups: context.groups.map((group) => ({
      key: group.key,
      name: group.name,
      net: settled.get(group.key)?.net ?? balances.get(group.key)?.net ?? 0,
      paid: balances.get(group.key)?.paid ?? 0,
      paidOut: settled.get(group.key)?.paidOut ?? 0,
      received: settled.get(group.key)?.received ?? 0,
      settled: settled.get(group.key)?.settled ?? false,
      share: balances.get(group.key)?.share ?? 0,
      splitNet: balances.get(group.key)?.net ?? 0,
      travelerIds: group.travelerIds,
    })),
    missingRate: result.missingRate,
    ...(result.settlement ? { settlement: result.settlement.summary } : {}),
    ...(summary ? {} : { people: view.balance.people }),
    totals: view.totals,
  };
}

function cursorOf(item: SplitItem): string {
  return `${item.date}|${item.target.id}`;
}
function isGuest(item: SplitItem): boolean {
  return item.target.kind === TripShareTargetKind.GUEST_EXPENSE;
}
function toPeople(people: PersonBody[]): SharePersonEntity[] {
  return people.map((person) => ({
    amount: person.amount ?? null,
    travelerId: person.travelerId,
    weight: person.weight ?? null,
  }));
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 159: the split of a trip. The API reads the finance targets of the trip and hands them to the travel use cases
// (modules never import each other); the rules live in the use cases.
@Injectable()
export class TripSplitService {
  constructor(
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly assertTripLinkableUseCase: AssertTripLinkableUseCase,
    private readonly getTripShareTargetsUseCase: GetTripShareTargetsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getFxRateForDateUseCase: GetFxRateForDateUseCase,
    private readonly getAllowedBudgetCategoriesUseCase: GetAllowedBudgetCategoriesUseCase,
    private readonly getTripSplitUseCase: GetTripSplitUseCase,
    private readonly setTripSplitSettingsUseCase: SetTripSplitSettingsUseCase,
    private readonly setTripSplitGroupsUseCase: SetTripSplitGroupsUseCase,
    private readonly setTripShareUseCase: SetTripShareUseCase,
    private readonly deleteTripShareUseCase: DeleteTripShareUseCase,
    private readonly bulkTripSharesUseCase: BulkTripSharesUseCase,
    private readonly createGuestExpenseUseCase: CreateGuestExpenseUseCase,
    private readonly updateGuestExpenseUseCase: UpdateGuestExpenseUseCase,
    private readonly deleteGuestExpenseUseCase: DeleteGuestExpenseUseCase,
    private readonly getGuestExpenseUseCase: GetGuestExpenseUseCase,
  ) {}

  async bulk(userId: string, tripId: string, body: BulkSharesBody): Promise<{ changed: number }> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return this.bulkTripSharesUseCase.execute({
      accessibleOwners,
      action: body.action,
      filter: body.filter,
      finance: await this.finance(accessibleOwners, tripId),
      refs: body.targets as ShareTargetRef[] | undefined,
      tripId,
      userId,
    });
  }

  async createGuestExpense(userId: string, tripId: string, body: CreateGuestExpenseBody) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const fields = await this.guestFields(userId, accessibleOwners, tripId, body, null);
    const expense = await this.createGuestExpenseUseCase.execute({
      ...fields,
      accessibleOwners,
      share: { mode: body.share.mode, people: toPeople(body.share.people) },
      tripId,
      userId,
    });

    return { expenseId: expense.id, item: await this.itemOf(accessibleOwners, tripId, expense.id) };
  }

  async deleteGuestExpense(userId: string, id: string): Promise<void> {
    await this.deleteGuestExpenseUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async deleteShare(userId: string, tripId: string, target: ShareTargetRef): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    await this.deleteTripShareUseCase.execute({
      accessibleOwners,
      ...(await this.finance(accessibleOwners, tripId)),
      target,
      tripId,
      userId,
    });
  }

  async finance(accessibleOwners: OwnerAccess[], tripId: string): Promise<SplitFinanceInput> {
    await this.assertTripLinkableUseCase.execute({ accessibleOwners, id: tripId });

    const { blocked, missingRate, targets } = await this.getTripShareTargetsUseCase.execute({
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      tripId,
    });

    return {
      blocked,
      missingRate,
      targets: targets.map((target) => ({
        amountBrl: target.amountBrl,
        categoryId: target.categoryId,
        date: target.date,
        description: target.description,
        estimated: target.estimated,
        id: target.id,
        kind: target.kind as TripShareTargetKind,
        parentSplitId: target.parentSplitId,
        partCount: target.partCount,
        projected: target.projected,
      })),
    };
  }

  async get(userId: string, tripId: string, summary: boolean): Promise<SplitApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return toSplitOutput(await this.read(accessibleOwners, tripId), summary);
  }

  async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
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

  async getGuestExpense(userId: string, id: string) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { expense } = await this.getGuestExpenseUseCase.execute({ accessibleOwners, id });

    return { expenseId: id, item: await this.itemOf(accessibleOwners, expense.tripId, id) };
  }

  async items(
    userId: string,
    tripId: string,
    query: { cursor?: string; state: 'ALL' | 'GUEST' | 'OURS' | 'SHARED' | 'UNDECIDED' },
  ): Promise<SplitItemsApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.read(accessibleOwners, tripId);

    if (!result.view) {
      return { items: [], nextCursor: null };
    }

    const filtered = result.view.items.filter((item) => {
      const guest = isGuest(item);

      switch (query.state) {
        case 'GUEST':
          return guest;
        case 'OURS':
        case 'UNDECIDED':
          return !guest && item.state === query.state;
        case 'SHARED':
          return item.state === 'SHARED';
        default:
          return true;
      }
    });
    const start = query.cursor
      ? filtered.findIndex((item) => cursorOf(item) === query.cursor) + 1
      : 0;
    const page = filtered.slice(start, start + SPLIT_ITEMS_PAGE);
    const hasMore = start + SPLIT_ITEMS_PAGE < filtered.length;

    return {
      items: page.map(toItemOutput),
      nextCursor: hasMore ? cursorOf(page[page.length - 1]) : null,
    };
  }

  async setGroups(userId: string, tripId: string, body: Body, summary = false) {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    await this.setTripSplitGroupsUseCase.execute({
      accessibleOwners,
      groups: body.groups as { id?: string; name?: string; travelerIds: string[] }[],
      tripId,
      userId,
    });

    return this.get(userId, tripId, summary);
  }

  async setSettings(
    userId: string,
    tripId: string,
    body: { defaultRule: TripShareDefaultRule; enabled: boolean },
  ) {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    await this.setTripSplitSettingsUseCase.execute({
      accessibleOwners,
      defaultRule: body.defaultRule,
      enabled: body.enabled,
      tripId,
      userId,
    });

    return this.get(userId, tripId, false);
  }

  async setShare(userId: string, tripId: string, body: SetShareBody) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const finance = await this.finance(accessibleOwners, tripId);
    const share = await this.setTripShareUseCase.execute({
      accessibleOwners,
      ...finance,
      mode: body.mode,
      people: body.people ? toPeople(body.people) : undefined,
      state: body.state as TripShareState,
      target: body.target,
      tripId,
      userId,
    });

    return {
      item: await this.itemOf(accessibleOwners, tripId, body.target.id, body.target.kind),
      shareId: share.id,
    };
  }

  async updateGuestExpense(userId: string, id: string, body: UpdateGuestExpenseBody) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { expense } = await this.getGuestExpenseUseCase.execute({ accessibleOwners, id });
    const merged = {
      amount: body.amount ?? expense.amount,
      categoryId: body.categoryId === undefined ? expense.categoryId : body.categoryId,
      currency: body.currency ?? expense.currency,
      date: body.date ?? expense.date,
      description: body.description ?? expense.description,
      fxRate: body.fxRate,
      notes: body.notes === undefined ? expense.notes : body.notes,
      paidByTravelerId: body.paidByTravelerId ?? expense.paidByTravelerId,
    };
    const unchangedRate =
      body.fxRate === undefined &&
      merged.currency === expense.currency &&
      merged.date === expense.date &&
      expense.fxRate !== null;
    const fields = await this.guestFields(
      userId,
      accessibleOwners,
      expense.tripId,
      merged,
      unchangedRate
        ? { rate: expense.fxRate as string, source: expense.fxRateSource as string }
        : null,
      body.categoryId === undefined || body.categoryId === expense.categoryId,
    );

    await this.updateGuestExpenseUseCase.execute({
      accessibleOwners,
      fields: {
        ...fields,
        share: body.share ? { mode: body.share.mode, people: toPeople(body.share.people) } : null,
      },
      id,
      userId,
    });

    return { expenseId: id, item: await this.itemOf(accessibleOwners, expense.tripId, id) };
  }

  // The rate of the day (or the typed one) and the BRL amount it gives (spec 159 FR 16).
  private async guestFields(
    userId: string,
    accessibleOwners: OwnerAccess[],
    tripId: string,
    body: {
      amount: number;
      categoryId?: null | string;
      currency: string;
      date: string;
      description: string;
      fxRate?: string;
      notes?: null | string;
      paidByTravelerId: string;
    },
    keptRate: { rate: string; source: string } | null,
    categoryUnchanged = false,
  ) {
    const trip = await this.assertTripLinkableUseCase.execute({ accessibleOwners, id: tripId });
    const rate = await this.rateOf(userId, body, keptRate);
    const categoryId = body.categoryId ?? null;
    const allowed =
      categoryId && !categoryUnchanged
        ? (
            await this.getAllowedBudgetCategoriesUseCase.execute({
              categoryIds: [categoryId],
              owner: trip.owner,
              ownerId: trip.ownerId,
            })
          ).allowed.includes(categoryId)
        : true;

    return {
      amount: body.amount,
      categoryAllowed: allowed,
      categoryId,
      currency: body.currency,
      date: body.date,
      description: body.description,
      fx: rate
        ? {
            amountBrl: computeValue(body.amount, rate.rate, body.currency),
            rate: rate.rate,
            source: rate.source,
          }
        : null,
      notes: body.notes ?? null,
      paidByTravelerId: body.paidByTravelerId,
    };
  }

  private async itemOf(
    accessibleOwners: OwnerAccess[],
    tripId: string,
    id: string,
    kind: TripShareTargetKind = TripShareTargetKind.GUEST_EXPENSE,
  ): Promise<SplitItemApiType> {
    const item = (await this.read(accessibleOwners, tripId)).view?.items.find(
      (candidate) => candidate.target.id === id && candidate.target.kind === kind,
    );

    if (!item) {
      throw new NotFoundException();
    }

    return toItemOutput(item);
  }

  private async rateOf(
    userId: string,
    body: { currency: string; date: string; fxRate?: string },
    kept: { rate: string; source: string } | null,
  ): Promise<{ rate: string; source: string } | null> {
    if (body.currency === 'BRL') {
      return null;
    }
    if (body.fxRate) {
      return { rate: body.fxRate, source: 'MANUAL' };
    }
    if (kept) {
      return kept;
    }

    try {
      const view = await this.getFxRateForDateUseCase.execute({
        currency: body.currency,
        date: body.date,
        today: utcToday(),
        userId,
      });

      return { rate: view.rate, source: view.source };
    } catch {
      // No rate for the day: the use case answers FX_RATE_REQUIRED and the client asks the user to type one.
      return null;
    }
  }

  async read(accessibleOwners: OwnerAccess[], tripId: string): Promise<TripSplitResult> {
    const finance = await this.finance(accessibleOwners, tripId);

    return this.getTripSplitUseCase.execute({ accessibleOwners, ...finance, tripId });
  }
}

import { ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';

import {
  CreateSettlementBody,
  SettlementApiType,
  SettlementsApiType,
  UpdateSettlementBody,
} from '@api/travel/v1/dto/settlement.dto';
import { SplitApiType } from '@api/travel/v1/dto/split.dto';
import { toSplitOutput, TripSplitService } from '@api/travel/v1/trip-split.service';
import { CreateSettlementRowUseCase } from '@finance/application/use-case/CreateSettlementRowUseCase';
import { DeleteSettlementRowUseCase } from '@finance/application/use-case/DeleteSettlementRowUseCase';
import { FindSettlementLinkCandidatesUseCase } from '@finance/application/use-case/FindSettlementLinkCandidatesUseCase';
import { FindSettlementRowsUseCase } from '@finance/application/use-case/FindSettlementRowsUseCase';
import { LinkSettlementRowUseCase } from '@finance/application/use-case/LinkSettlementRowUseCase';
import { ReleaseSettlementRowUseCase } from '@finance/application/use-case/ReleaseSettlementRowUseCase';
import { UpdateSettlementRowUseCase } from '@finance/application/use-case/UpdateSettlementRowUseCase';
import { SettlementDirection, SettlementRowSummary } from '@finance/domain/entity/SettlementRow';
import { computeValue } from '@finance/domain/service/LocalAmount';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { CreateTripSettlementUseCase } from '@travel/application/use-case/CreateTripSettlementUseCase';
import { DeleteTripSettlementUseCase } from '@travel/application/use-case/DeleteTripSettlementUseCase';
import { GetTripSettlementUseCase } from '@travel/application/use-case/GetTripSettlementUseCase';
import { ListTripSettlementsUseCase } from '@travel/application/use-case/ListTripSettlementsUseCase';
import { ReleaseTripSettlementRowsUseCase } from '@travel/application/use-case/ReleaseTripSettlementRowsUseCase';
import { ResolveTripSettlementUseCase } from '@travel/application/use-case/ResolveTripSettlementUseCase';
import { UpdateTripSettlementUseCase } from '@travel/application/use-case/UpdateTripSettlementUseCase';
import { WaiveTripDebtUseCase } from '@travel/application/use-case/WaiveTripDebtUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { HOUSEHOLD_KEY, TripSettlementFinanceMode } from '@travel/domain/enum';
import { planRowSteps, RowStep } from '@travel/domain/service/SettlementRowPlan';
import { isInternal, resolveSide } from '@travel/domain/service/SettlementSides';
import { SplitGroup } from '@travel/domain/service/SplitGroups';

type Language = 'en' | 'pt';
interface Rate {
  amountBrl: number;
  fxRate: null | string;
  fxRateSource: null | string;
}

function refusal(code: string, message: string, status = 422): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: status });
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 160: settlements of a trip. The API aggregates the travel use cases with the finance row use cases; every write
// route runs inside the activity recorder's transaction, so the settlement and its finance row commit together.
@Injectable()
export class TripSettlementService {
  constructor(
    private readonly splitService: TripSplitService,
    private readonly assertTripLinkableUseCase: AssertTripLinkableUseCase,
    private readonly getFxRateForDateUseCase: GetFxRateForDateUseCase,
    private readonly resolveUseCase: ResolveTripSettlementUseCase,
    private readonly createUseCase: CreateTripSettlementUseCase,
    private readonly updateUseCase: UpdateTripSettlementUseCase,
    private readonly deleteUseCase: DeleteTripSettlementUseCase,
    private readonly getUseCase: GetTripSettlementUseCase,
    private readonly listUseCase: ListTripSettlementsUseCase,
    private readonly waiveUseCase: WaiveTripDebtUseCase,
    private readonly releaseRowsUseCase: ReleaseTripSettlementRowsUseCase,
    private readonly createRow: CreateSettlementRowUseCase,
    private readonly linkRow: LinkSettlementRowUseCase,
    private readonly updateRow: UpdateSettlementRowUseCase,
    private readonly releaseRow: ReleaseSettlementRowUseCase,
    private readonly deleteRow: DeleteSettlementRowUseCase,
    private readonly findRows: FindSettlementRowsUseCase,
    private readonly findCandidates: FindSettlementLinkCandidatesUseCase,
  ) {}

  async candidates(
    userId: string,
    tripId: string,
    query: { currency: string; date: string; direction: 'IN' | 'OUT' },
  ) {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);

    await this.assertTripLinkableUseCase.execute({ accessibleOwners, id: tripId });

    const items = await this.findCandidates.execute({
      accessibleOwners,
      currency: query.currency,
      date: query.date,
      direction: query.direction as SettlementDirection,
      tripId,
    });

    return {
      items: items.map((item) => ({
        accountId: item.accountId,
        categoryId: item.categoryId,
        date: item.date,
        description: item.description,
        id: item.id,
        value: item.value,
      })),
      lookups: {
        accounts: Object.fromEntries(
          items.map((item) => [item.accountId, { name: item.accountName }]),
        ),
        categories: Object.fromEntries(
          items.map((item) => [item.categoryId, { name: item.categoryName }]),
        ),
      },
    };
  }

  async create(userId: string, tripId: string, body: CreateSettlementBody, language: Language) {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);
    const resolved = await this.resolveUseCase.execute({
      accessibleOwners,
      currency: body.currency,
      financeMode: body.financeMode,
      from: body.from,
      kind: body.kind,
      to: body.to,
      tripId,
    });
    const direction = this.directionOf(resolved.household);
    const row = await this.writeRow({
      accessibleOwners,
      amount: body.amount ?? 0,
      body,
      currency: body.currency,
      date: body.date ?? '',
      direction,
      language,
      mode: body.financeMode,
      otherName: this.nameOf(
        resolved.context.groups,
        resolved.context.trip,
        direction === SettlementDirection.IN ? body.from : body.to,
      ),
      tripId,
    });
    const amount = row.amount ?? body.amount ?? 0;
    const date = row.date ?? body.date ?? '';
    const rate = await this.rateOf(userId, amount, body.currency, date, body.fxRate);
    const created = await this.createUseCase.execute({
      input: {
        amount,
        amountBrl: rate.amountBrl,
        currency: body.currency,
        date,
        financeMode: body.financeMode,
        from: resolved.from,
        fxRate: rate.fxRate,
        fxRateSource: rate.fxRateSource,
        kind: body.kind,
        linkedPreviousCategoryId: row.previousCategoryId,
        note: body.note ?? null,
        to: resolved.to,
        transactionId: row.transactionId,
      },
      tripId,
      userId,
    });

    return this.respond(accessibleOwners, userId, tripId, [created]);
  }

  // Spec 160 FR 28: a trip delete deletes the CREATE rows and releases the LINK rows before the cascade.
  async delete(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);
    const existing = await this.getUseCase.execute({ accessibleOwners, id, write: true });

    await this.assertRowOwned(userId, existing);
    await this.deleteUseCase.execute({ id });
    await this.cleanRow(existing, existing.financeMode, TripSettlementFinanceMode.NONE);
  }

  async releaseTripRows(userId: string, tripId: string): Promise<void> {
    const rows = await this.releaseRowsUseCase.execute({
      accessibleOwners: await this.splitService.getAccessibleOwners(userId),
      tripId,
    });

    for (const transactionId of rows.created) {
      await this.deleteRow.execute({ transactionId });
    }
    for (const row of rows.linked) {
      await this.releaseRow.execute(row);
    }
  }

  // Spec 160 FR 24: "Left to settle" for the Home AFTER card (none while the split is off or everything is settled).
  private async assertRowOwned(userId: string, settlement: TripSettlementEntity): Promise<void> {
    if (!settlement.transactionId) {
      return;
    }

    const [row] = await this.findRows.execute({ ids: [settlement.transactionId] });

    if (row && row.owner === OwnerType.USER && row.ownerId !== userId) {
      throw new ForbiddenException({
        code: 'SETTLEMENT_ROW_NOT_OWNED',
        message: 'Only the owner of the finance row can change this settlement',
        statusCode: 403,
      });
    }
  }

  private async cleanRow(
    existing: TripSettlementEntity,
    from: TripSettlementFinanceMode,
    to: TripSettlementFinanceMode,
  ): Promise<void> {
    if (!existing.transactionId) {
      return;
    }
    for (const step of planRowSteps({ from, sameLinkedRow: false, to })) {
      if (step === RowStep.DELETE_ROW) {
        await this.deleteRow.execute({ transactionId: existing.transactionId });
      } else if (step === RowStep.RELEASE_ROW) {
        await this.releaseRow.execute({
          previousCategoryId: existing.linkedPreviousCategoryId,
          transactionId: existing.transactionId,
        });
      }
    }
  }

  private directionOf(household: 'FROM' | 'TO' | null): SettlementDirection {
    return household === 'FROM' ? SettlementDirection.OUT : SettlementDirection.IN;
  }

  async homeLines(accessibleOwners: OwnerAccess[], tripId: string) {
    const result = await this.splitService.read(accessibleOwners, tripId);
    const settlement = result.settlement;

    if (!result.context.settings.enabled || !settlement || settlement.summary.allSettled) {
      return [];
    }

    const debtors = settlement.groups
      .filter((group) => group.net < 0)
      .sort((a, b) => a.net - b.net);
    const creditors = settlement.groups
      .filter((group) => group.net > 0)
      .sort((a, b) => b.net - a.net);

    if (debtors.length === 0) {
      return [];
    }

    const names = (key: string) => this.nameOf(result.context.groups, result.context.trip, key);
    const householdOnly = debtors.length === 1 && debtors[0].key === HOUSEHOLD_KEY;
    const top = householdOnly
      ? creditors[0]
      : (debtors.find((group) => group.key !== HOUSEHOLD_KEY) ?? debtors[0]);

    return [
      {
        amount: householdOnly ? -debtors[0].net : -top.net,
        debtor: top.key,
        debtorName: names(top.key),
        householdOwes: householdOnly,
        kind: 'SETTLEMENT' as const,
        moreCount: householdOnly ? 0 : debtors.length - 1,
      },
    ];
  }

  async list(userId: string, tripId: string, query: { cursor?: string; travelerId?: string }) {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);
    const result = await this.listUseCase.execute({ accessibleOwners, tripId, ...query });

    return {
      items: await this.toItems(userId, result.items, result.context.groups),
      nextCursor: result.nextCursor,
    } satisfies SettlementsApiType;
  }

  private nameOf(
    groups: SplitGroup[],
    trip: { travelers: { id: string; name: string }[] },
    key: string,
  ): string {
    const group = groups.find((candidate) => candidate.key === key);

    if (!group) {
      return '';
    }

    return (
      group.name ??
      group.travelerIds
        .map((id) => trip.travelers.find((traveler) => traveler.id === id)?.name ?? '')
        .join(', ')
    );
  }

  private async rateOf(
    userId: string,
    amount: number,
    currency: string,
    date: string,
    typed?: string,
    kept: { rate: string; source: string } | null = null,
  ): Promise<Rate> {
    if (currency === 'BRL') {
      return { amountBrl: amount, fxRate: null, fxRateSource: null };
    }

    let rate: { rate: string; source: string } | null = null;

    if (typed) {
      rate = { rate: typed, source: 'MANUAL' };
    } else if (kept) {
      rate = kept;
    } else {
      try {
        const view = await this.getFxRateForDateUseCase.execute({
          currency,
          date,
          today: utcToday(),
          userId,
        });

        rate = { rate: view.rate, source: view.source };
      } catch {
        rate = null;
      }
    }

    if (!rate) {
      throw refusal('FX_RATE_REQUIRED', 'Type the exchange rate for this day');
    }

    return {
      amountBrl: computeValue(amount, rate.rate, currency),
      fxRate: rate.rate,
      fxRateSource: rate.source,
    };
  }

  private async respond(
    accessibleOwners: OwnerAccess[],
    userId: string,
    tripId: string,
    created: TripSettlementEntity[],
  ) {
    const result = await this.splitService.read(accessibleOwners, tripId);
    const items = await this.toItems(userId, created, result.context.groups, result);
    const split: SplitApiType = toSplitOutput(result, true);

    return { items, split };
  }

  private async toItems(
    userId: string,
    settlements: TripSettlementEntity[],
    groups: SplitGroup[],
    result?: { settlement: { groups: { key: string; net: number }[] } | null },
  ): Promise<SettlementApiType[]> {
    const rows = new Map<string, SettlementRowSummary>(
      (
        await this.findRows.execute({
          ids: settlements.flatMap((settlement) => settlement.transactionId ?? []),
        })
      ).map((row) => [row.id, row]),
    );

    return settlements.map((settlement) => {
      const from = resolveSide(settlement.from, groups);
      const to = resolveSide(settlement.to, groups);
      const row = settlement.transactionId ? rows.get(settlement.transactionId) : undefined;
      const redacted = row !== undefined && row.owner === OwnerType.USER && row.ownerId !== userId;
      const net = result?.settlement?.groups.find((group) => group.key === from)?.net;

      return {
        amount: settlement.amount,
        amountBrl: settlement.amountBrl,
        canEdit: !redacted,
        currency: settlement.currency,
        date: settlement.date,
        financeMode: settlement.financeMode,
        from,
        fromTravelerIds: settlement.from.travelerIds,
        fxRate: settlement.fxRate,
        fxRateSource: settlement.fxRateSource,
        id: settlement.id,
        internal: isInternal(from, to) || from === null || to === null,
        kind: settlement.kind,
        note: settlement.note,
        ...(net !== undefined && net > 0 ? { overpaid: true } : {}),
        to,
        toTravelerIds: settlement.to.travelerIds,
        transaction: row
          ? {
              accountId: redacted ? null : row.accountId,
              accountName: redacted ? null : row.accountName,
              id: row.id,
              redacted,
            }
          : null,
      };
    });
  }

  async update(userId: string, id: string, body: UpdateSettlementBody, language: Language) {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);
    const existing = await this.getUseCase.execute({ accessibleOwners, id, write: true });
    const tripId = existing.tripId;
    const { context } = await this.splitService.read(accessibleOwners, tripId);

    await this.assertRowOwned(userId, existing);

    const currentFrom = resolveSide(existing.from, context.groups) ?? '';
    const currentTo = resolveSide(existing.to, context.groups) ?? '';
    const from = body.from ?? currentFrom;
    const to = body.to ?? currentTo;

    if (
      existing.financeMode !== TripSettlementFinanceMode.NONE &&
      (from !== currentFrom || to !== currentTo)
    ) {
      throw refusal(
        'SETTLEMENT_DIRECTION_LOCKED',
        'The payer and the receiver cannot change while the settlement has a row',
      );
    }

    const mode = body.financeMode ?? existing.financeMode;
    const currency = body.currency ?? existing.currency;
    const resolved = await this.resolveUseCase.execute({
      accessibleOwners,
      currency,
      financeMode: mode,
      from,
      kind: existing.kind,
      to,
      tripId,
    });
    const direction = this.directionOf(resolved.household);
    const sameLinkedRow =
      body.transactionId === undefined || body.transactionId === existing.transactionId;
    const steps = planRowSteps({ from: existing.financeMode, sameLinkedRow, to: mode });
    let amount = body.amount ?? existing.amount;
    let date = body.date ?? existing.date;
    let transactionId = existing.transactionId;
    let previous = existing.linkedPreviousCategoryId;

    for (const step of steps) {
      if (step === RowStep.DELETE_ROW && existing.transactionId) {
        await this.deleteRow.execute({ transactionId: existing.transactionId });
        transactionId = null;
      } else if (step === RowStep.RELEASE_ROW && existing.transactionId) {
        await this.releaseRow.execute({
          previousCategoryId: existing.linkedPreviousCategoryId,
          transactionId: existing.transactionId,
        });
        transactionId = null;
        previous = null;
      } else if (step === RowStep.UPDATE_ROW && existing.transactionId) {
        const [current] = await this.findRows.execute({ ids: [existing.transactionId] });

        await this.updateRow.execute({
          accessibleOwners,
          accountId: body.accountId ?? current?.accountId ?? '',
          currency,
          date,
          notes: body.note === undefined ? existing.note : body.note,
          transactionId: existing.transactionId,
          value: amount,
        });
      } else if (step === RowStep.CREATE_ROW || step === RowStep.LINK_ROW) {
        const written = await this.writeRow({
          accessibleOwners,
          amount,
          body: { ...body, accountId: body.accountId, transactionId: body.transactionId },
          currency,
          date,
          direction,
          language,
          mode:
            step === RowStep.CREATE_ROW
              ? TripSettlementFinanceMode.CREATE
              : TripSettlementFinanceMode.LINK,
          otherName: this.nameOf(
            context.groups,
            context.trip,
            direction === SettlementDirection.IN ? from : to,
          ),
          tripId,
        });

        amount = written.amount ?? amount;
        date = written.date ?? date;
        transactionId = written.transactionId;
        previous = written.previousCategoryId;
      }
    }

    if (mode === TripSettlementFinanceMode.NONE) {
      transactionId = null;
      previous = null;
    }

    const kept =
      body.fxRate === undefined &&
      currency === existing.currency &&
      date === existing.date &&
      existing.fxRate
        ? { rate: existing.fxRate, source: existing.fxRateSource ?? 'MANUAL' }
        : null;
    const rate = await this.rateOf(userId, amount, currency, date, body.fxRate, kept);
    const updated = await this.updateUseCase.execute({
      id,
      input: {
        amount,
        amountBrl: rate.amountBrl,
        currency,
        date,
        financeMode: mode,
        from: resolved.from,
        fxRate: rate.fxRate,
        fxRateSource: rate.fxRateSource,
        kind: existing.kind,
        linkedPreviousCategoryId: previous,
        note: body.note === undefined ? existing.note : body.note,
        to: resolved.to,
        transactionId,
      },
      userId,
    });
    const response = await this.respond(accessibleOwners, userId, tripId, [updated]);

    return { item: response.items[0], split: response.split };
  }

  async waive(userId: string, tripId: string, group: string) {
    const accessibleOwners = await this.splitService.getAccessibleOwners(userId);
    const finance = await this.splitService.finance(accessibleOwners, tripId);
    const created = await this.waiveUseCase.execute({
      accessibleOwners,
      group,
      today: utcToday(),
      tripId,
      userId,
      ...finance,
    });

    return this.respond(accessibleOwners, userId, tripId, created);
  }

  // Writes (CREATE) or links (LINK) the finance row and answers the values the settlement takes from it.
  private async writeRow(params: {
    accessibleOwners: OwnerAccess[];
    amount: number;
    body: { accountId?: string; note?: null | string; transactionId?: string };
    currency: string;
    date: string;
    direction: SettlementDirection;
    language: Language;
    mode: TripSettlementFinanceMode;
    otherName: string;
    tripId: string;
  }): Promise<{
    amount?: number;
    date?: string;
    previousCategoryId: null | string;
    transactionId: null | string;
  }> {
    if (params.mode === TripSettlementFinanceMode.CREATE) {
      if (!params.body.accountId) {
        throw refusal('SETTLEMENT_ACCOUNT_REQUIRED', 'Choose the account');
      }

      const created = await this.createRow.execute({
        accessibleOwners: params.accessibleOwners,
        accountId: params.body.accountId,
        currency: params.currency,
        date: params.date,
        description: `${params.language === 'pt' ? 'Acerto' : 'Settlement'} · ${params.otherName}`,
        direction: params.direction,
        notes: params.body.note ?? null,
        tripId: params.tripId,
        value: params.amount,
      });

      return { previousCategoryId: null, transactionId: created.transactionId };
    }
    if (params.mode === TripSettlementFinanceMode.LINK) {
      if (!params.body.transactionId) {
        throw refusal('SETTLEMENT_LINK_INVALID', 'Choose the transaction to link');
      }

      const linked = await this.linkRow.execute({
        accessibleOwners: params.accessibleOwners,
        currency: params.currency,
        direction: params.direction,
        transactionId: params.body.transactionId,
        tripId: params.tripId,
      });

      return {
        amount: linked.value,
        date: linked.date,
        previousCategoryId: linked.previousCategoryId,
        transactionId: linked.transactionId,
      };
    }

    return { previousCategoryId: null, transactionId: null };
  }
}

import { Inject, Injectable } from '@nestjs/common';

import {
  GuestExpenseData,
  GuestExpenseRow,
  ITripSplitDatasource,
  ShareRow,
  ShareWriteData,
} from '@travel/data/repository/datasource/ITripSplitDatasource';
import {
  GuestExpenseEntity,
  GuestExpenseInput,
  ShareTargetRef,
  StoredSplitGroup,
  TravelerSplitUsage,
  TripShareEntity,
  TripShareInput,
  TripSplitSettingsEntity,
} from '@travel/domain/entity/TripSplitEntity';
import {
  TripShareDefaultRule,
  TripShareMode,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';
import { ITripSplitRepository } from '@travel/domain/repository';

function targetOf(row: ShareRow): ShareTargetRef {
  const kind = row.target_kind as TripShareTargetKind;
  const id =
    row.transaction_id ??
    row.installment_plan_id ??
    row.recurrence_id ??
    row.split_id ??
    row.guest_expense_id ??
    '';

  return { id, kind };
}
function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function toGuestData(input: GuestExpenseInput): GuestExpenseData {
  return {
    amount: input.amount,
    amount_brl: input.amountBrl,
    category_id: input.categoryId,
    currency: input.currency,
    date: new Date(`${input.date}T00:00:00.000Z`),
    description: input.description,
    fx_rate: input.fxRate,
    fx_rate_source: input.fxRateSource,
    notes: input.notes,
    paid_by_traveler_id: input.paidByTravelerId,
  };
}
function toGuestExpense(row: GuestExpenseRow): GuestExpenseEntity {
  return {
    amount: Number(row.amount),
    amountBrl: Number(row.amount_brl),
    categoryId: row.category_id,
    currency: row.currency,
    date: toDay(row.date),
    description: row.description,
    fxRate: row.fx_rate === null ? null : row.fx_rate.toString(),
    fxRateSource: row.fx_rate_source,
    id: row.id,
    notes: row.notes,
    paidByTravelerId: row.paid_by_traveler_id,
    tripId: row.trip_id,
  };
}
function toShare(row: ShareRow): TripShareEntity {
  return {
    id: row.id,
    mode: row.mode as null | TripShareMode,
    people: row.people.map((person) => ({
      amount: person.amount === null ? null : Number(person.amount),
      travelerId: person.traveler_id,
      weight: person.weight === null ? null : Number(person.weight),
    })),
    state: row.state as TripShareState,
    target: targetOf(row),
    tripId: row.trip_id,
  };
}
function toShareData(
  input: Partial<TripShareInput> & Pick<TripShareInput, 'mode' | 'people'>,
): ShareWriteData {
  return {
    mode: input.mode,
    people: input.people.map((person) => ({
      amount: person.amount,
      travelerId: person.travelerId,
      weight: person.weight,
    })),
    state: input.state ?? 'SHARED',
    target: input.target ?? { id: '', kind: TripShareTargetKind.GUEST_EXPENSE },
  };
}

@Injectable()
export class TripSplitRepository implements ITripSplitRepository {
  constructor(@Inject('ITripSplitDatasource') private readonly datasource: ITripSplitDatasource) {}

  async countGuestExpenses(tripId: string): Promise<number> {
    return this.datasource.countGuestExpenses(tripId);
  }

  async createGuestExpense(
    tripId: string,
    expense: GuestExpenseInput,
    share: Pick<TripShareInput, 'mode' | 'people'>,
    userId: string,
  ): Promise<GuestExpenseEntity> {
    return toGuestExpense(
      await this.datasource.createGuestExpense(
        tripId,
        toGuestData(expense),
        toShareData(share),
        userId,
      ),
    );
  }

  async deleteGuestExpense(id: string): Promise<boolean> {
    return this.datasource.deleteGuestExpense(id);
  }

  async findGroups(tripId: string): Promise<StoredSplitGroup[]> {
    return (await this.datasource.findGroups(tripId)).map((row) => ({
      id: row.id,
      name: row.name,
      position: row.position,
      travelerIds: row.travelers.map((traveler) => traveler.id),
    }));
  }

  async findGuestExpense(id: string): Promise<GuestExpenseEntity | null> {
    const row = await this.datasource.findGuestExpense(id);

    return row ? toGuestExpense(row) : null;
  }

  async findSettings(tripId: string): Promise<null | TripSplitSettingsEntity> {
    const row = await this.datasource.findSettings(tripId);

    return row
      ? { defaultRule: row.default_rule as TripShareDefaultRule, enabled: row.enabled }
      : null;
  }

  async findShares(tripId: string): Promise<TripShareEntity[]> {
    return (await this.datasource.findShares(tripId)).map(toShare);
  }

  async findUsage(tripId: string, travelerIds: string[]): Promise<TravelerSplitUsage[]> {
    return this.datasource.findUsage(tripId, travelerIds);
  }

  async listGuestExpenses(tripId: string): Promise<GuestExpenseEntity[]> {
    return (await this.datasource.listGuestExpenses(tripId)).map(toGuestExpense);
  }

  async pruneShares(tripId: string, validTargets: ShareTargetRef[]): Promise<number> {
    return this.datasource.pruneShares(tripId, validTargets);
  }

  async redistribute(
    tripId: string,
    travelerIds: string[],
  ): Promise<{ deletedGuestExpenses: number; unsharedTargets: number }> {
    return this.datasource.redistribute(tripId, travelerIds);
  }

  async replaceGroups(
    tripId: string,
    groups: { id?: string; name: string; travelerIds: string[] }[],
  ): Promise<void> {
    await this.datasource.replaceGroups(tripId, groups);
  }

  async saveSettings(
    tripId: string,
    settings: TripSplitSettingsEntity,
    userId: string,
  ): Promise<void> {
    await this.datasource.saveSettings(tripId, settings.enabled, settings.defaultRule, userId);
  }

  async updateGuestExpense(
    id: string,
    expense: GuestExpenseInput,
    share: null | Pick<TripShareInput, 'mode' | 'people'>,
    userId: string,
  ): Promise<GuestExpenseEntity> {
    return toGuestExpense(
      await this.datasource.updateGuestExpense(
        id,
        toGuestData(expense),
        share ? toShareData(share) : null,
        userId,
      ),
    );
  }

  async writeShares(
    tripId: string,
    changes: { deletes: ShareTargetRef[]; upserts: TripShareInput[] },
    userId: null | string,
  ): Promise<TripShareEntity[]> {
    const rows = await this.datasource.writeShares(
      tripId,
      { deletes: changes.deletes, upserts: changes.upserts.map(toShareData) },
      userId,
    );

    return rows.map(toShare);
  }
}

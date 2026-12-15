import { Inject, Injectable } from '@nestjs/common';

import {
  ITripSettlementDatasource,
  SettlementData,
  SettlementRow,
} from '@travel/data/repository/datasource/ITripSettlementDatasource';
import {
  TripSettlementEntity,
  TripSettlementInput,
} from '@travel/domain/entity/TripSettlementEntity';
import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';
import { ITripSettlementRepository } from '@travel/domain/repository';

export function toSettlement(row: SettlementRow): TripSettlementEntity {
  // A CREATE/LINK settlement whose row was purged (FK SET NULL) is read as NONE (spec 160 section 6).
  const orphan = row.transaction_id === null && row.finance_mode !== TripSettlementFinanceMode.NONE;

  return {
    amount: Number(row.amount),
    amountBrl: Number(row.amount_brl),
    createdBy: row.created_by,
    currency: row.currency,
    date: row.date.toISOString().slice(0, 10),
    financeMode: orphan
      ? TripSettlementFinanceMode.NONE
      : (row.finance_mode as TripSettlementFinanceMode),
    from: { household: row.from_household, travelerIds: row.from_traveler_ids },
    fxRate: row.fx_rate === null ? null : String(row.fx_rate),
    fxRateSource: row.fx_rate_source,
    id: row.id,
    kind: row.kind as TripSettlementKind,
    linkedPreviousCategoryId: row.linked_previous_category_id,
    note: row.note,
    to: { household: row.to_household, travelerIds: row.to_traveler_ids },
    transactionId: row.transaction_id,
    tripId: row.trip_id,
  };
}

function toData(input: TripSettlementInput): SettlementData {
  return {
    amount: input.amount,
    amount_brl: input.amountBrl,
    currency: input.currency,
    date: new Date(`${input.date}T00:00:00.000Z`),
    finance_mode: input.financeMode,
    from_household: input.from.household,
    from_traveler_ids: input.from.travelerIds,
    fx_rate: input.fxRate,
    fx_rate_source: input.fxRateSource,
    kind: input.kind,
    linked_previous_category_id: input.linkedPreviousCategoryId,
    note: input.note,
    to_household: input.to.household,
    to_traveler_ids: input.to.travelerIds,
    transaction_id: input.transactionId,
  };
}

@Injectable()
export class TripSettlementRepository implements ITripSettlementRepository {
  constructor(
    @Inject('ITripSettlementDatasource') private readonly datasource: ITripSettlementDatasource,
  ) {}

  async count(tripId: string): Promise<number> {
    return this.datasource.count(tripId);
  }

  async countByTravelers(tripId: string, travelerIds: string[]): Promise<Map<string, number>> {
    return this.datasource.countByTravelers(tripId, travelerIds);
  }

  async create(
    tripId: string,
    input: TripSettlementInput,
    userId: string,
  ): Promise<TripSettlementEntity> {
    return toSettlement(await this.datasource.create(tripId, toData(input), userId));
  }

  async delete(id: string): Promise<boolean> {
    return this.datasource.delete(id);
  }

  async find(id: string): Promise<null | TripSettlementEntity> {
    const row = await this.datasource.find(id);

    return row ? toSettlement(row) : null;
  }

  async findAll(tripId: string): Promise<TripSettlementEntity[]> {
    return (await this.datasource.findAll(tripId)).map(toSettlement);
  }

  async findByTransaction(transactionId: string): Promise<null | TripSettlementEntity> {
    const row = await this.datasource.findByTransaction(transactionId);

    return row ? toSettlement(row) : null;
  }

  async list(
    tripId: string,
    params: { cursor?: string; limit: number; travelerId?: string },
  ): Promise<TripSettlementEntity[]> {
    return (await this.datasource.list(tripId, params)).map(toSettlement);
  }

  async update(
    id: string,
    input: TripSettlementInput,
    userId: string,
  ): Promise<TripSettlementEntity> {
    return toSettlement(await this.datasource.update(id, toData(input), userId));
  }
}

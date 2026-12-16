import { Inject, Injectable } from '@nestjs/common';

import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import {
  IFinanceTripDatasource,
  TripRowRecord,
} from '@finance/data/repository/datasource/IFinanceTripDatasource';
import {
  TripGroupInfo,
  TripGroupRef,
  TripGroupType,
  TripLinkCandidate,
  TripRow,
  TripUnlinkScope,
} from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { FindTripCandidatesParams, IFinanceTripRepository } from '@finance/domain/repository';
import { FxRateSource } from '@finance/domain/service/LocalAmount';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function toRow(record: TripRowRecord): TripRow {
  return {
    accountId: record.account_id,
    accountName: record.account?.name ?? null,
    amountEstimated: record.amount_estimated,
    bookingId: record.trip_booking_id,
    cardTitle: record.credit_card?.title ?? null,
    categoryIcon: record.category.icon,
    categoryIconColor: record.category.icon_color,
    categoryId: record.category_id,
    categoryName: record.category.name,
    createdAt: record.created_at,
    creditCardId: record.credit_card_id,
    currency: record.currency,
    date: toCalendarDate(record.date),
    description: record.description,
    id: record.id,
    installmentCount: record.installment_plan?.installment_count ?? null,
    installmentNumber: record.installment_number,
    installmentPlanId: record.installment_plan_id,
    local:
      record.original_amount !== null &&
      record.original_currency !== null &&
      record.fx_rate !== null &&
      record.fx_rate_source !== null
        ? {
            fxRate: record.fx_rate.toFixed(6),
            fxRateSource: record.fx_rate_source as FxRateSource,
            originalAmount: record.original_amount,
            originalCurrency: record.original_currency,
          }
        : null,
    occurrenceNumber: record.occurrence_number,
    owner: OwnerType[record.owner],
    ownerId: record.owner_id,
    paid: record.paid,
    projected: record.projected,
    recurrenceId: record.recurrence_id,
    splitDescription: record.split?.description ?? null,
    splitId: record.split_id,
    systemKey: record.category.system_key
      ? SystemCategoryKey[record.category.system_key as keyof typeof SystemCategoryKey]
      : null,
    transferDescription: record.transfer?.description ?? null,
    transferId: record.transfer_id,
    type: TransactionType[record.type],
    value: record.value,
  };
}

@Injectable()
export class FinanceTripRepository implements IFinanceTripRepository {
  constructor(
    @Inject('IFinanceTripDatasource') private readonly tripDatasource: IFinanceTripDatasource,
  ) {}

  async countRows(tripId: string): Promise<number> {
    return this.tripDatasource.countRows(tripId);
  }

  async findCandidates(params: FindTripCandidatesParams): Promise<TripLinkCandidate[]> {
    const records = await this.tripDatasource.findCandidates(params);

    return records.map((record) => ({
      currency: record.currency,
      date: toCalendarDate(record.d),
      description: record.description,
      ...(record.frequency_unit && record.frequency_interval
        ? { frequency: { interval: record.frequency_interval, unit: record.frequency_unit } }
        : {}),
      groupId: record.group_id,
      groupType: TripGroupType[record.group_type as keyof typeof TripGroupType],
      ...(record.installment_count ? { installmentCount: record.installment_count } : {}),
      owner: OwnerType[record.owner],
      ownerId: record.owner_id,
      ...(record.projected ? { projected: true } : {}),
      ...(record.source_name ? { sourceName: record.source_name } : {}),
      value: record.value,
    }));
  }

  async findGroups(refs: TripGroupRef[]): Promise<TripGroupInfo[]> {
    const records = await this.tripDatasource.findGroups(
      refs.map((ref) => ({ group_id: ref.groupId, group_type: ref.groupType })),
    );

    return records.map((record) => ({
      bookingId: record.trip_booking_id,
      externallyLocked: record.external_lock,
      groupId: record.group_id,
      groupType: TripGroupType[record.group_type as keyof typeof TripGroupType],
      owner: OwnerType[record.owner],
      ownerId: record.owner_id,
      stockPurchase: record.stock_purchase,
      systemRow: record.system_row,
      tripId: record.trip_id,
    }));
  }

  async findPopularCategoryIds(params: {
    excludeTripId: string;
    limit: number;
    owner: OwnerType;
    ownerId: string;
  }): Promise<string[]> {
    return this.tripDatasource.findPopularCategoryIds(params);
  }

  async findRowById(tripId: string, rowId: string): Promise<null | TripRow> {
    const record = await this.tripDatasource.findRowById(tripId, rowId);

    return record ? toRow(record) : null;
  }

  async findRows(tripId: string): Promise<TripRow[]> {
    return (await this.tripDatasource.findRows(tripId)).map(toRow);
  }

  async findRowsByTrips(tripIds: string[]): Promise<{ row: TripRow; tripId: string }[]> {
    return (await this.tripDatasource.findRowsByTrips(tripIds)).map((record) => ({
      row: toRow(record),
      tripId: record.trip_id,
    }));
  }

  async linkGroups(
    tripId: string,
    refs: TripGroupRef[],
    bookingId?: string,
  ): Promise<null | number> {
    return this.tripDatasource.linkGroups(
      tripId,
      refs.map((ref) => ({ group_id: ref.groupId, group_type: ref.groupType })),
      bookingId,
    );
  }

  async unlinkBookingGroup(bookingId: string, ref: TripGroupRef): Promise<void> {
    await this.tripDatasource.unlinkBookingGroup(bookingId, {
      group_id: ref.groupId,
      group_type: ref.groupType,
    });
  }

  async unlinkRow(tripId: string, rowId: string, scope: TripUnlinkScope): Promise<boolean> {
    return this.tripDatasource.unlinkRow(tripId, rowId, scope);
  }

  async unlinkUserFromFamilyTrips(userId: string, familyId: string): Promise<number> {
    return this.tripDatasource.unlinkUserFromFamilyTrips(userId, familyId);
  }
}

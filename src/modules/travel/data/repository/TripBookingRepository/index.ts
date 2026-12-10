import { Inject, Injectable } from '@nestjs/common';

import {
  ITripBookingDatasource,
  TripBookingRow,
} from '@travel/data/repository/datasource/ITripBookingDatasource';
import { TripBookingEntity, TripBookingWrite } from '@travel/domain/entity/TripBookingEntity';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';
import { ITripBookingRepository } from '@travel/domain/repository';

function fromTime(value: Date | null): null | string {
  return value === null ? null : value.toISOString().slice(11, 16);
}
function toData(booking: TripBookingWrite) {
  return {
    address: booking.address,
    all_travelers: booking.allTravelers,
    confirmation_code: booking.confirmationCode,
    currency: booking.currency,
    destination_id: booking.destinationId,
    end_date: booking.endDate === null ? null : toDate(booking.endDate),
    end_time: toTime(booking.endTime),
    flight_number: booking.flightNumber,
    from_place: booking.fromPlace,
    notes: booking.notes,
    pay_at_property: booking.payAtProperty,
    phone: booking.phone,
    start_date: toDate(booking.startDate),
    start_time: toTime(booking.startTime),
    status: booking.status,
    supplier: booking.supplier,
    title: booking.title,
    to_place: booking.toPlace,
    total_amount: booking.totalAmount === null ? null : BigInt(booking.totalAmount),
    url: booking.url,
  };
}
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}
function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function toEntity(row: TripBookingRow): TripBookingEntity {
  return {
    address: row.address,
    allTravelers: row.all_travelers,
    confirmationCode: row.confirmation_code,
    createdAt: row.created_at,
    currency: row.currency,
    destinationId: row.destination_id,
    endDate: row.end_date === null ? null : toDay(row.end_date),
    endTime: fromTime(row.end_time),
    flightNumber: row.flight_number,
    fromPlace: row.from_place,
    id: row.id,
    kind: row.kind as TripBookingKind,
    notes: row.notes,
    payAtProperty: row.pay_at_property,
    phone: row.phone,
    startDate: toDay(row.start_date),
    startTime: fromTime(row.start_time),
    status: row.status as TripBookingStatus,
    supplier: row.supplier,
    title: row.title,
    toPlace: row.to_place,
    totalAmount: row.total_amount === null ? null : Number(row.total_amount),
    travelerIds: row.travelers.map((link) => link.traveler_id),
    tripId: row.trip_id,
    updatedAt: row.updated_at,
    url: row.url,
  };
}
function toTime(value: null | string): Date | null {
  return value === null ? null : new Date(`1970-01-01T${value}:00.000Z`);
}
function travelersOf(booking: TripBookingWrite): string[] {
  return booking.allTravelers ? [] : booking.travelerIds;
}

@Injectable()
export class TripBookingRepository implements ITripBookingRepository {
  constructor(
    @Inject('ITripBookingDatasource') private readonly datasource: ITripBookingDatasource,
  ) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.datasource.count(tripId);
  }

  async create(
    tripId: string,
    booking: TripBookingWrite,
    creatorId: string,
  ): Promise<TripBookingEntity> {
    return toEntity(
      await this.datasource.create(
        { ...toData(booking), created_by: creatorId, kind: booking.kind, trip_id: tripId },
        travelersOf(booking),
      ),
    );
  }

  async delete(id: string): Promise<string[]> {
    return this.datasource.delete(id);
  }

  async findById(id: string): Promise<null | TripBookingEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async listByTrip(tripId: string): Promise<TripBookingEntity[]> {
    return (await this.datasource.list(tripId)).map(toEntity);
  }

  async save(id: string, booking: TripBookingWrite): Promise<TripBookingEntity> {
    return toEntity(await this.datasource.update(id, toData(booking), travelersOf(booking)));
  }
}

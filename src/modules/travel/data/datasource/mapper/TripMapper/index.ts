import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripRow } from '@travel/data/repository/datasource/ITripDatasource';
import { TripDestinationEntity, TripEntity } from '@travel/domain/entity/TripEntity';
import {
  TripDestinationGeoStatus,
  TripEstimateMode,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';

export function toDestinationEntity(
  destination: TripRow['destinations'][number],
): TripDestinationEntity {
  return {
    countryCode: destination.country_code,
    geo:
      destination.geo_latitude !== null &&
      destination.geo_longitude !== null &&
      destination.geo_timezone !== null
        ? {
            elevation: destination.geo_elevation_m,
            label: destination.geo_label ?? '',
            latitude: Number(destination.geo_latitude),
            longitude: Number(destination.geo_longitude),
            sourceId: Number(destination.geo_source_id ?? 0),
            timezone: destination.geo_timezone,
          }
        : null,
    geoStatus: destination.geo_status as TripDestinationGeoStatus,
    id: destination.id,
    name: destination.name,
  };
}
export function toTripEntity(row: TripRow): TripEntity {
  return {
    closedAt: row.closed_at,
    color: row.color,
    createdAt: row.created_at,
    creatorId: row.creator_id,
    currency: row.currency,
    destinations: row.destinations.map(toDestinationEntity),
    durationDays: row.duration_days,
    ...(row.end_date ? { endDate: day(row.end_date) } : {}),
    estimateAmount: row.estimate_amount === null ? null : Number(row.estimate_amount),
    estimateMode: row.estimate_mode as null | TripEstimateMode,
    icon: row.icon,
    id: row.id,
    name: row.name,
    notes: row.notes,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
    ...(row.start_date ? { startDate: day(row.start_date) } : {}),
    status: row.status as TripStatus,
    statusChangedAt: row.status_changed_at,
    // FR 16: a MEMBER's name is the user's current name, a GUEST's is stored.
    travelers: row.travelers.map((traveler) => ({
      formerMember: traveler.former_member,
      id: traveler.id,
      kind: traveler.kind as TripTravelerKind,
      name: (traveler.kind === 'MEMBER' ? traveler.user?.name : traveler.name) ?? '',
      travelModeOff: traveler.travel_mode_off,
      userId: traveler.user_id,
    })),
    whenMonth: row.when_month,
    whenYear: row.when_year,
  };
}

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}

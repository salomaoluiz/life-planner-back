import {
  day,
  ownerRef,
  SnapshotReader,
  TRAVEL,
} from '@activity/data/datasource/ActivitySnapshotDatasource/helpers';
import { ActivitySnapshot } from '@activity/domain/entity/ActivitySnapshot';
import { ActivityEntityType } from '@activity/domain/enum';
import { PrismaClient } from '@db/client';

// Spec 143 FR 28: name, dates, status, currency, destinations and traveler names (members read from the user).
async function trip(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.trip.findUnique({
    include: {
      destinations: { orderBy: { position: 'asc' } },
      travelers: { include: { user: { select: { name: true } } }, orderBy: { position: 'asc' } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP,
    fields: {
      currency: row.currency,
      destinations: row.destinations.map((item) => `${item.name} (${item.country_code})`),
      endDate: day(row.end_date),
      name: row.name,
      startDate: day(row.start_date),
      status: row.status,
      travelers: row.travelers.map((item) =>
        item.kind === 'MEMBER' ? item.user?.name : item.name,
      ),
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

export const TRAVEL_SNAPSHOTS: Partial<Record<ActivityEntityType, SnapshotReader>> = {
  [ActivityEntityType.TRIP]: trip,
};

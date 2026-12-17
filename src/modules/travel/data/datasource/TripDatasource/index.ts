import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripDatasource,
  TRIP_INCLUDE,
  TripCandidatesQuery,
  TripCountRow,
  TripHomeRow,
  TripListQuery,
  TripLookupRow,
  TripPlaceCountRow,
  TripRow,
} from '@travel/data/repository/datasource/ITripDatasource';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripGroup, TripTravelerKind } from '@travel/domain/enum';
import { NewTripTraveler, TripIdeaBlockerCounts, TripWrite } from '@travel/domain/repository';
import { guestNameKey, TripCursor, TripIdeasCursor } from '@travel/domain/service/TripRules';
import { geocodeKey } from '@travel/domain/service/WeatherKeys';

const GUEST_NAME_LIMIT = 60;
const DESTINATION_PARK = 1000;
const GEO_RESET = {
  geo_elevation_m: null,
  geo_label: null,
  geo_latitude: null,
  geo_longitude: null,
  geo_resolved_at: null,
  geo_source_id: null,
  geo_status: 'PENDING' as const,
  geo_timezone: null,
};
const HOME_AFTER_DAYS = 7;
const DAY_MS = 86_400_000;

function ownersWhere(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Prisma.TripWhereInput {
  return { OR: owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })) };
}
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}
function travelerData(traveler: NewTripTraveler, position: number) {
  const isMember = traveler.kind === TripTravelerKind.MEMBER;

  return {
    kind: traveler.kind,
    name: isMember ? null : (traveler.name as string),
    position,
    user_id: isMember ? (traveler.userId as string) : null,
    // A row that becomes (or is) a MEMBER is not a former member.
    ...(isMember ? { former_member: false } : {}),
  };
}
// FR 19: CURRENT = IN_PROGRESS then PLANNING by start date; PAST = DONE (+ CANCELLED) newest start first.
// Postgres orders an enum by declaration (PLANNING < IN_PROGRESS), so `status desc` lists IN_PROGRESS first.
function dateCursor(query: TripListQuery): TripCursor | undefined {
  return query.cursor && 'date' in query.cursor ? query.cursor : undefined;
}
function ideasCursor(query: TripListQuery): TripIdeasCursor | undefined {
  return query.cursor && 'whenSort' in query.cursor ? query.cursor : undefined;
}
function listArgs(query: TripListQuery): Prisma.TripFindManyArgs {
  const base = ownersWhere(query.owners);

  if (query.group === TripGroup.IDEAS) {
    const cursor = ideasCursor(query);
    const after: Prisma.TripWhereInput[] = [];

    if (cursor) {
      const createdAt = new Date(cursor.createdAt);

      if (cursor.whenSort === null) {
        after.push({
          OR: [{ created_at: { lt: createdAt } }, { created_at: createdAt, id: { gt: cursor.id } }],
          when_sort: null,
        });
      } else {
        after.push({
          OR: [
            { when_sort: { gt: cursor.whenSort } },
            { created_at: { lt: createdAt }, when_sort: cursor.whenSort },
            { created_at: createdAt, id: { gt: cursor.id }, when_sort: cursor.whenSort },
            { when_sort: null },
          ],
        });
      }
    }

    return {
      orderBy: [
        { when_sort: { nulls: 'last', sort: 'asc' } },
        { created_at: 'desc' },
        { id: 'asc' },
      ],
      where: { AND: [base, { status: 'IDEA' }, ...after] },
    };
  }

  const cursor = dateCursor(query);

  if (query.group === TripGroup.PAST) {
    const statuses: ('CANCELLED' | 'DONE')[] = query.includeCancelled
      ? ['DONE', 'CANCELLED']
      : ['DONE'];
    const after: Prisma.TripWhereInput[] = cursor
      ? [
          {
            OR: [
              { start_date: { lt: toDate(cursor.date) } },
              { id: { gt: cursor.id }, start_date: toDate(cursor.date) },
            ],
          },
        ]
      : [];

    return {
      orderBy: [{ start_date: 'desc' }, { id: 'asc' }],
      where: { AND: [base, { status: { in: statuses } }, ...after] },
    };
  }

  const after: Prisma.TripWhereInput[] = cursor
    ? [
        {
          OR: [
            {
              OR: [
                { start_date: { gt: toDate(cursor.date) } },
                { id: { gt: cursor.id }, start_date: toDate(cursor.date) },
              ],
              status: cursor.rank === 0 ? 'IN_PROGRESS' : 'PLANNING',
            },
            ...(cursor.rank === 0 ? [{ status: 'PLANNING' as const }] : []),
          ],
        },
      ]
    : [];

  return {
    orderBy: [{ status: 'desc' }, { start_date: 'asc' }, { id: 'asc' }],
    where: { AND: [base, { status: { in: ['IN_PROGRESS', 'PLANNING'] } }, ...after] },
  };
}
function uniqueName(name: string, taken: Set<string>): string {
  const base = name.trim().slice(0, GUEST_NAME_LIMIT) || 'Guest';
  let candidate = base;

  for (let index = 2; taken.has(guestNameKey(candidate)); index += 1) {
    const suffix = ` (${index})`;

    candidate = `${base.slice(0, GUEST_NAME_LIMIT - suffix.length)}${suffix}`;
  }

  return candidate;
}

@Injectable()
export class TripDatasource implements ITripDatasource {
  constructor(private readonly db: Database) {}
  // FR 18: the rows become GUEST rows (same id) with the user's current name. A name already used by a guest of
  // that trip gets a number, so the unique guest name never blocks a member leaving.
  async convertMembersToGuests(userId: string, familyId: string): Promise<number> {
    return this.db.client.$transaction(async (tx) => {
      // Spec 153: a member that leaves loses their calendar links to the family's trips.
      await tx.tripCalendarFeed.deleteMany({
        where: { trip: { owner: 'FAMILY', owner_id: familyId }, user_id: userId },
      });
      const rows = await tx.tripTraveler.findMany({
        include: { user: { select: { name: true } } },
        where: { trip: { owner: 'FAMILY', owner_id: familyId }, user_id: userId },
      });
      if (rows.length === 0) {
        return 0;
      }
      const guests = await tx.tripTraveler.findMany({
        select: { name: true, trip_id: true },
        where: { kind: 'GUEST', trip_id: { in: rows.map((row) => row.trip_id) } },
      });
      for (const row of rows) {
        const taken = new Set(
          guests
            .filter((guest) => guest.trip_id === row.trip_id)
            .map((guest) => guestNameKey(guest.name as string)),
        );
        const name = uniqueName(row.user?.name ?? '', taken);
        await tx.tripTraveler.update({
          data: { former_member: true, kind: 'GUEST', name, user_id: null },
          where: { id: row.id },
        });
        guests.push({ name, trip_id: row.trip_id });
      }
      return rows.length;
    });
  }

  async count(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<TripCountRow[]> {
    const rows = await this.db.client.trip.groupBy({
      _count: { _all: true },
      by: ['status'],
      where: ownersWhere(owners),
    });
    return rows.map((row) => ({ count: row._count._all, status: row.status }));
  }

  async countIdeaBlockers(tripId: string): Promise<TripIdeaBlockerCounts> {
    const client = this.db.client;
    const where = { trip_id: tripId };
    const [
      bookings,
      itineraryItems,
      itineraryDays,
      checklist,
      packing,
      budget,
      savingsGoal,
      wallets,
      currencyPlan,
      splitSettings,
      guestExpenses,
      shares,
      settlements,
    ] = await Promise.all([
      client.tripBooking.count({ where }),
      client.tripItineraryItem.count({ where }),
      client.tripItineraryDay.count({ where }),
      client.tripChecklistItem.count({ where }),
      client.tripPackingItem.count({ where }),
      client.tripBudget.count({ where }),
      client.tripSavingsGoal.count({ where }),
      client.tripWallet.count({ where }),
      client.tripCurrencyPlan.count({ where }),
      client.tripSplitSettings.count({ where }),
      client.tripGuestExpense.count({ where }),
      client.tripExpenseShare.count({ where }),
      client.tripSettlement.count({ where }),
    ]);

    return {
      BOOKINGS: bookings,
      BUDGET: budget,
      CHECKLIST: checklist,
      CURRENCY_PLAN: currencyPlan,
      ITINERARY: itineraryItems + itineraryDays,
      PACKING: packing,
      SAVINGS_GOAL: savingsGoal,
      SETTLEMENTS: settlements,
      SPLIT: splitSettings + guestExpenses + shares,
      WALLETS: wallets,
    };
  }

  async countPlaces(tripIds: string[]): Promise<TripPlaceCountRow[]> {
    if (tripIds.length === 0) {
      return [];
    }

    const rows = await this.db.client.tripPlace.groupBy({
      _count: { _all: true },
      by: ['trip_id'],
      where: { trip_id: { in: tripIds } },
    });

    return rows.map((row) => ({ count: row._count._all, trip_id: row.trip_id }));
  }

  async create(trip: TripWrite, creatorId: string): Promise<TripRow> {
    return this.db.client.trip.create({
      data: {
        color: trip.color,
        creator_id: creatorId,
        currency: trip.currency,
        destinations: {
          create: trip.destinations.map((destination, position) => ({
            country_code: destination.countryCode,
            name: destination.name,
            position,
          })),
        },
        duration_days: trip.durationDays ?? null,
        end_date: trip.endDate == null ? null : toDate(trip.endDate),
        estimate_amount: trip.estimateAmount == null ? null : BigInt(trip.estimateAmount),
        estimate_mode: trip.estimateMode ?? null,
        icon: trip.icon,
        name: trip.name,
        notes: trip.notes ?? null,
        owner: trip.owner,
        owner_id: trip.ownerId,
        start_date: trip.startDate == null ? null : toDate(trip.startDate),
        status: trip.status,
        travelers: {
          create: trip.travelers.map((traveler, position) => travelerData(traveler, position)),
        },
        when_month: trip.whenMonth ?? null,
        when_year: trip.whenYear ?? null,
      },
      include: TRIP_INCLUDE,
    });
  }

  // Spec 152 FR 18: the attachment keys are read (and locked) inside the same transaction that deletes the trip.
  async deleteById(id: string): Promise<string[]> {
    return this.db.client.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ storage_key: string; thumb_key: null | string }[]>(
        Prisma.sql`SELECT "storage_key", "thumb_key" FROM "trip_booking_attachments" WHERE "trip_id" = ${id} FOR UPDATE`,
      );

      await tx.trip.delete({ where: { id } });

      return rows.flatMap((row) =>
        row.thumb_key ? [row.storage_key, row.thumb_key] : [row.storage_key],
      );
    });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.trip.deleteMany({ where: { owner, owner_id: ownerId } });
    return result.count;
  }

  async findActiveTravelModeTrips(userId: string): Promise<TripRow[]> {
    return this.db.client.trip.findMany({
      include: TRIP_INCLUDE,
      orderBy: [{ start_date: 'desc' }, { id: 'asc' }],
      where: {
        status: 'IN_PROGRESS',
        travelers: { some: { kind: 'MEMBER', travel_mode_off: false, user_id: userId } },
      },
    });
  }

  // Spec 154 FR 1: the status and date windows of every moment, in SQL; DONE trips back up to 7 days.
  async findById(id: string): Promise<null | TripRow> {
    return this.db.client.trip.findUnique({
      include: TRIP_INCLUDE,
      relationLoadStrategy: 'join',
      where: { id },
    });
  }

  async findHomeCandidates(
    userId: string,
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<TripHomeRow[]> {
    const member = { former_member: false, kind: 'MEMBER' as const, user_id: userId };
    const doneFrom = new Date(toDate(today).getTime() - HOME_AFTER_DAYS * DAY_MS);

    return this.db.client.trip.findMany({
      select: {
        created_at: true,
        end_date: true,
        id: true,
        owner: true,
        owner_id: true,
        start_date: true,
        status: true,
        travelers: { select: { home_dismissed_at: true }, where: member },
      },
      where: {
        AND: [
          ownersWhere(owners),
          { travelers: { some: member } },
          {
            OR: [
              { start_date: { lte: toDate(today) }, status: 'IN_PROGRESS' },
              { end_date: { gte: doneFrom }, status: 'DONE' },
              { end_date: { gte: toDate(today) }, status: 'PLANNING' },
            ],
          },
        ],
      },
    });
  }

  async setHomeDismissed(tripId: string, userId: string, at: Date | null): Promise<void> {
    await this.db.client.tripTraveler.updateMany({
      data: { home_dismissed_at: at },
      where: { kind: 'MEMBER', trip_id: tripId, user_id: userId },
    });
  }

  // Spec 148: the trips of a comparison in ONE query.
  async findByIds(ids: string[]): Promise<TripRow[]> {
    return this.db.client.trip.findMany({
      include: TRIP_INCLUDE,
      relationLoadStrategy: 'join',
      where: { id: { in: ids } },
    }) as Promise<TripRow[]>;
  }

  // Spec 148 FR 16: every trip of the owners but IDEA, newest start first (id ascending breaks ties like the past list).
  async findLookups(ids: string[]): Promise<TripLookupRow[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.trip.findMany({
      select: { color: true, icon: true, id: true, name: true, owner: true, owner_id: true },
      where: { id: { in: ids }, status: { not: 'IDEA' } },
    });
  }

  async listCandidates(query: TripCandidatesQuery): Promise<TripRow[]> {
    const { cursor } = query;

    return this.db.client.trip.findMany({
      include: TRIP_INCLUDE,
      orderBy: [{ start_date: 'desc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      take: query.limit + 1,
      where: {
        AND: [
          ownersWhere(query.owners),
          { status: { not: 'IDEA' } },
          ...(cursor
            ? [
                {
                  OR: [
                    { start_date: { lt: toDate(cursor.date) } },
                    { id: { gt: cursor.id }, start_date: toDate(cursor.date) },
                  ],
                },
              ]
            : []),
        ],
      },
    }) as Promise<TripRow[]>;
  }

  async setTravelModeOff(tripId: string, userId: string, off: boolean): Promise<void> {
    await this.db.client.tripTraveler.updateMany({
      data: { travel_mode_off: off },
      where: { kind: 'MEMBER', trip_id: tripId, user_id: userId },
    });
  }
  // FR 17: distinct names (accent and case insensitive) by prefix, the most recently added first.
  async findGuestNames(
    owner: OwnerType,
    ownerId: string,
    prefix: string,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.db.client.$queryRaw<{ name: string }[]>`
      SELECT (array_agg(tt."name" ORDER BY tt."created_at" DESC))[1] AS "name"
      FROM "trip_travelers" tt
      JOIN "trips" t ON t."id" = tt."trip_id"
      WHERE tt."kind" = 'GUEST'
        AND t."owner" = ${owner}::"OwnerType"
        AND t."owner_id" = ${ownerId}
        AND starts_with(lower(immutable_unaccent(tt."name")), lower(immutable_unaccent(${prefix})))
      GROUP BY lower(immutable_unaccent(tt."name"))
      ORDER BY MAX(tt."created_at") DESC
      LIMIT ${limit}`;
    return rows.map((row) => row.name);
  }

  async list(query: TripListQuery): Promise<TripRow[]> {
    return this.db.client.trip.findMany({
      ...listArgs(query),
      include: TRIP_INCLUDE,
      relationLoadStrategy: 'join',
      take: query.limit + 1,
    }) as Promise<TripRow[]>;
  }
  // FR 18: destinations replace in full; a traveler with an id of the trip keeps its row, the others are created and
  // the rows not sent are removed (deletes first, so a freed guest name can be reused).
  async update(
    id: string,
    trip: TripWrite,
    changedStatus: boolean,
    keepBudgetCategoryIds?: string[],
  ): Promise<TripRow> {
    return this.db.client.$transaction(async (tx) => {
      const before = await tx.trip.findUniqueOrThrow({ select: { owner: true }, where: { id } });

      await tx.trip.update({
        data: {
          color: trip.color,
          currency: trip.currency,
          duration_days: trip.durationDays ?? null,
          end_date: trip.endDate == null ? null : toDate(trip.endDate),
          estimate_amount: trip.estimateAmount == null ? null : BigInt(trip.estimateAmount),
          estimate_mode: trip.estimateMode ?? null,
          icon: trip.icon,
          name: trip.name,
          notes: trip.notes ?? null,
          owner: trip.owner,
          owner_id: trip.ownerId,
          start_date: trip.startDate == null ? null : toDate(trip.startDate),
          status: trip.status,
          ...(changedStatus ? { status_changed_at: new Date() } : {}),
          when_month: trip.whenMonth ?? null,
          when_year: trip.whenYear ?? null,
        },
        where: { id },
      });
      // Spec 154 FR 16: back to PLANNING or IN_PROGRESS, the dismissal of the Home card no longer applies.
      if (changedStatus && (trip.status === 'IN_PROGRESS' || trip.status === 'PLANNING')) {
        await tx.tripTraveler.updateMany({
          data: { home_dismissed_at: null },
          where: { trip_id: id },
        });
      }
      await this.replaceDestinations(tx, id, trip.destinations);
      await tx.tripTraveler.deleteMany({
        where: {
          id: { notIn: trip.travelers.flatMap((traveler) => traveler.id ?? []) },
          trip_id: id,
        },
      });
      for (const [position, traveler] of trip.travelers.entries()) {
        if (traveler.id) {
          await tx.tripTraveler.update({
            data: travelerData(traveler, position),
            where: { id: traveler.id },
          });
        } else {
          await tx.tripTraveler.create({
            data: { ...travelerData(traveler, position), trip_id: id },
          });
        }
      }
      if (keepBudgetCategoryIds) {
        await this.dropBudgetLines(tx, id, keepBudgetCategoryIds);
      }
      if (before?.owner === 'USER' && trip.owner === 'FAMILY') {
        await this.remapPlaceCategories(tx, id, trip.ownerId);
        await this.cleanSavingsGoalForFamily(tx, id, trip.ownerId);
      }
      // Spec 162 FR 1: a plan in another currency than the new one is cleared (its amount was in the old currency).
      if (trip.currency) {
        await tx.tripCurrencyPlan.deleteMany({
          where: { currency: { not: trip.currency }, trip_id: id },
        });
      }
      // Spec 161 FR 5: the deadline never stays after the (new) departure. An idea has no dates or goal.
      if (trip.startDate != null) {
        await tx.$executeRaw(
          Prisma.sql`UPDATE "trip_savings_goals" SET "deadline" = ${trip.startDate}::date - 1, "updated_at" = now()
            WHERE "trip_id" = ${id} AND "deadline" > ${trip.startDate}::date`,
        );
      }
      if (trip.shiftItineraryDays) {
        await this.shiftItinerary(tx, id, trip.shiftItineraryDays);
      }

      return tx.trip.findUniqueOrThrow({ include: TRIP_INCLUDE, where: { id } });
    });
  }

  // Spec 161 section 4: on a move to a family the sources that are not the family's go and a personal transfer series
  // is unlinked, in the same transaction.
  private async cleanSavingsGoalForFamily(
    tx: Prisma.TransactionClient,
    tripId: string,
    familyId: string,
  ): Promise<void> {
    const goal = await tx.tripSavingsGoal.findUnique({
      select: {
        id: true,
        recurrence: { select: { owner: true, owner_id: true, to_account_id: true } },
      },
      where: { trip_id: tripId },
    });

    if (!goal) {
      return;
    }

    await tx.tripSavingsGoalSource.deleteMany({
      where: {
        goal_id: goal.id,
        NOT: {
          OR: [
            { account: { owner: 'FAMILY', owner_id: familyId } },
            { asset: { owner: 'FAMILY', owner_id: familyId } },
          ],
        },
      },
    });

    const series = goal.recurrence;
    const destinationKept = series?.to_account_id
      ? (await tx.tripSavingsGoalSource.count({
          where: { account_id: series.to_account_id, goal_id: goal.id },
        })) > 0
      : false;

    if (series && (series.owner !== 'FAMILY' || series.owner_id !== familyId || !destinationKept)) {
      await tx.tripSavingsGoal.update({
        data: { transfer_recurrence_id: null },
        where: { id: goal.id },
      });
    }
  }

  // Spec 150 FR 22 (151 FR 17: booking items never shift, they follow the booking dates): two passes through a far offset, so the unique (trip, date) of the day settings never collides.
  private async shiftItinerary(
    tx: Prisma.TransactionClient,
    tripId: string,
    delta: number,
  ): Promise<void> {
    const far = 100_000;

    for (const step of [delta + far, -far]) {
      await tx.$executeRaw(
        Prisma.sql`UPDATE "trip_itinerary_days" SET "date" = "date" + ${step}::int WHERE "trip_id" = ${tripId}`,
      );
      await tx.$executeRaw(
        Prisma.sql`UPDATE "trip_itinerary_items" SET "day" = "day" + ${step}::int WHERE "trip_id" = ${tripId}`,
      );
    }
  }

  // Spec 149 section 4: on a move to a family, each personal category the places use becomes the family category with
  // the same normalized name, or a copy of it; the personal categories stay with the user.
  private async remapPlaceCategories(
    tx: Prisma.TransactionClient,
    tripId: string,
    familyId: string,
  ): Promise<void> {
    const used = await tx.tripPlace.findMany({
      distinct: ['category_id'],
      select: { category: true },
      where: { category_id: { not: null }, trip_id: tripId },
    });

    for (const { category } of used) {
      if (!category || category.owner !== 'USER') {
        continue;
      }

      let target = await tx.tripPlaceCategory.findFirst({
        where: {
          archived_at: null,
          name_key: category.name_key,
          owner: 'FAMILY',
          owner_id: familyId,
        },
      });

      if (!target) {
        const suggestionTaken = category.suggestion_key
          ? await tx.tripPlaceCategory.findFirst({
              select: { id: true },
              where: {
                owner: 'FAMILY',
                owner_id: familyId,
                suggestion_key: category.suggestion_key,
              },
            })
          : null;

        target = await tx.tripPlaceCategory.create({
          data: {
            color: category.color,
            icon: category.icon,
            name: category.name,
            name_key: category.name_key,
            owner: 'FAMILY',
            owner_id: familyId,
            suggestion_key: suggestionTaken ? null : category.suggestion_key,
          },
        });
      }

      await tx.tripPlace.updateMany({
        data: { category_id: target.id },
        where: { category_id: category.id, trip_id: tripId },
      });
    }
  }

  // Spec 149: destinations that carry an id of the trip keep their row (so places keep pointing at them); the others
  // are created and the rows not sent are removed. A write that sends no ids keeps the 143 behavior (replace all).
  // The `(trip_id, position)` unique is dodged by moving the kept rows out of the way first.
  private async replaceDestinations(
    tx: Prisma.TransactionClient,
    tripId: string,
    destinations: { countryCode: string; id?: string; name: string }[],
  ): Promise<void> {
    const keptIds = destinations.flatMap((destination) => destination.id ?? []);
    const known = keptIds.length
      ? await tx.tripDestination.findMany({
          select: { country_code: true, id: true, name: true },
          where: { id: { in: keptIds }, trip_id: tripId },
        })
      : [];
    const knownIds = new Set(known.map((row) => row.id));
    const knownById = new Map(known.map((row) => [row.id, row]));

    await tx.tripDestination.deleteMany({
      where: { id: { notIn: [...knownIds] }, trip_id: tripId },
    });

    for (const [index, destination] of destinations.entries()) {
      if (destination.id && knownIds.has(destination.id)) {
        await tx.tripDestination.update({
          data: { position: DESTINATION_PARK + index },
          where: { id: destination.id },
        });
      }
    }
    for (const [position, destination] of destinations.entries()) {
      const data = {
        country_code: destination.countryCode,
        name: destination.name,
        position,
      };

      if (destination.id && knownIds.has(destination.id)) {
        // Spec 158 FR 5: a changed name or country sends the destination back to PENDING (its city is looked up again);
        // an unchanged one keeps its city, `MANUAL` included.
        const before = knownById.get(destination.id);
        const changed =
          before === undefined ||
          before.country_code !== destination.countryCode ||
          geocodeKey(before.name, '', '') !== geocodeKey(destination.name, '', '');

        await tx.tripDestination.update({
          data: changed ? { ...data, ...GEO_RESET } : data,
          where: { id: destination.id },
        });
      } else {
        await tx.tripDestination.create({ data: { ...data, trip_id: tripId } });
      }
    }
  }

  // Spec 146 FR 6: the lines of a category the new owner cannot use go with the move; a budget left with no line and no
  // Others amount goes too (FR 1).
  private async dropBudgetLines(
    tx: Prisma.TransactionClient,
    tripId: string,
    keepCategoryIds: string[],
  ): Promise<void> {
    await tx.tripBudgetLine.deleteMany({
      where: { category_id: { notIn: keepCategoryIds }, trip_id: tripId },
    });
    await tx.tripBudget.deleteMany({
      where: { lines: { none: {} }, other_amount: null, trip_id: tripId },
    });
  }
}

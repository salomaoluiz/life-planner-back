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
      wallets: {
        include: { account: { select: { name: true } } },
        orderBy: { created_at: 'asc' },
      },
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
      durationDays: row.duration_days,
      endDate: day(row.end_date),
      estimate:
        row.estimate_mode === null || row.estimate_amount === null
          ? null
          : { amount: Number(row.estimate_amount), mode: row.estimate_mode },
      name: row.name,
      notes: row.notes,
      startDate: day(row.start_date),
      status: row.status,
      travelers: row.travelers.map((item) =>
        item.kind === 'MEMBER' ? item.user?.name : item.name,
      ),
      whenMonth: row.when_month,
      whenYear: row.when_year,
      // Spec 162 FR 29: marking, unmarking and the opening rate record an UPDATE of the trip.
      wallets: row.wallets.map(
        (wallet) =>
          `${wallet.account.name}${wallet.opening_rate === null ? '' : ` · opening ${wallet.opening_rate.toString()}`}`,
      ),
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 146 FR 15: the lines (category name as the trip owner sees it, amount in BRL cents) and the Others amount.
async function tripBudget(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripBudget.findUnique({
    include: {
      lines: { include: { category: { select: { name: true } } }, orderBy: { position: 'asc' } },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { trip_id: id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.trip_id,
    entityType: ActivityEntityType.TRIP_BUDGET,
    fields: {
      // Spec 147: a line outside the daily allowance says so.
      lines: row.lines.map(
        (line) => `${line.category.name}: ${line.amount}${line.in_daily ? '' : ' · outside daily'}`,
      ),
      otherAmount: row.other_amount === null ? null : Number(row.other_amount),
      otherInDaily: row.other_in_daily,
    },
    label: row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 162 FR 29: the plan amount, the currency and the alert rate; keyed by the trip id.
async function tripCurrencyPlan(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripCurrencyPlan.findUnique({
    include: { trip: { select: { name: true, owner: true, owner_id: true, start_date: true } } },
    relationLoadStrategy: 'join',
    where: { trip_id: id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.trip_id,
    entityType: ActivityEntityType.TRIP_CURRENCY_PLAN,
    fields: {
      alertRate: row.alert_rate === null ? null : row.alert_rate.toString(),
      currency: row.currency,
      targetAmount: row.target_amount,
    },
    label: row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 161 FR 26: target mode, deadline, the sources with their caps and the transfer link; keyed by the trip id.
async function tripSavingsGoal(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripSavingsGoal.findUnique({
    include: {
      sources: {
        include: { account: { select: { name: true } }, asset: { select: { name: true } } },
        orderBy: { position: 'asc' },
      },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { trip_id: id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.trip_id,
    entityType: ActivityEntityType.TRIP_SAVINGS_GOAL,
    fields: {
      deadline: day(row.deadline),
      followBudget: row.follow_budget,
      sources: row.sources.map(
        (source) =>
          `${source.account?.name ?? source.asset?.name ?? ''}${
            source.cap_amount === null ? '' : ` · cap ${source.cap_amount}`
          }`,
      ),
      targetAmount: row.target_amount === null ? null : Number(row.target_amount),
      transferLinked: row.transfer_recurrence_id !== null,
    },
    label: row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 149 FR 21: name, trip, category, destination, priority, cost and the visit.
async function tripPlace(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripPlace.findUnique({
    include: {
      category: { select: { name: true } },
      destination: { select: { name: true } },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_PLACE,
    fields: {
      category: row.category?.name ?? null,
      cost: row.cost_amount === null ? null : `${row.cost_amount} ${row.cost_currency}`,
      destination: row.destination?.name ?? null,
      name: row.name,
      priority: row.priority,
      rating: row.rating,
      recommend: row.recommend,
      trip: row.trip.name,
      visitedOn: row.visited_on ? day(row.visited_on) : null,
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 149 FR 21: name, color, icon and whether it is archived.
async function tripPlaceCategory(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripPlaceCategory.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.created_at),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_PLACE_CATEGORY,
    fields: {
      archived: row.archived_at !== null,
      color: row.color,
      icon: row.icon,
      name: row.name,
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 155 FR 24: title, group, deadline (days before departure), responsible name and trip name.
async function tripChecklistItem(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripChecklistItem.findUnique({
    include: {
      traveler: { include: { user: { select: { name: true } } } },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    fields: {
      daysBefore: row.days_before,
      group: row.group,
      responsible: row.traveler ? (row.traveler.user?.name ?? row.traveler.name) : null,
      title: row.title,
      trip: row.trip.name,
    },
    label: row.title,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 155 FR 24: name, owner and item count.
async function tripChecklistTemplate(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripChecklistTemplate.findUnique({
    include: { _count: { select: { items: true } } },
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.created_at),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_CHECKLIST_TEMPLATE,
    fields: { itemCount: row._count.items, name: row.name },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 156 FR 27: name, category, quantity text, whose name and trip name. Ticking is never recorded.
function quantityText(mode: string, quantity: null | number, max: null | number): null | string {
  if (quantity === null || mode === 'NONE') {
    return null;
  }

  return mode === 'FIXED' ? `${quantity}` : `${quantity}/day${max === null ? '' : ` (max ${max})`}`;
}
async function tripPackingItem(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripPackingItem.findUnique({
    include: {
      traveler: { include: { user: { select: { name: true } } } },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    fields: {
      category: row.category,
      name: row.name,
      quantity: quantityText(row.quantity_mode, row.quantity, row.quantity_max),
      toBuy: row.to_buy,
      trip: row.trip.name,
      whose: row.traveler ? (row.traveler.user?.name ?? row.traveler.name) : null,
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 156 FR 27: name, owner and item count.
async function tripPackingTemplate(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripPackingTemplate.findUnique({
    include: { _count: { select: { items: true } } },
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.created_at),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_PACKING_TEMPLATE,
    fields: { itemCount: row._count.items, name: row.name },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 150 FR 24: kind, place or title, day, times and trip name.
async function tripItineraryItem(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripItineraryItem.findUnique({
    include: {
      place: { select: { name: true } },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.day),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_ITINERARY_ITEM,
    fields: {
      day: day(row.day),
      endTime: row.end_time ? row.end_time.toISOString().slice(11, 16) : null,
      kind: row.kind,
      startTime: row.start_time ? row.start_time.toISOString().slice(11, 16) : null,
      trip: row.trip.name,
    },
    label: row.place?.name ?? row.title ?? '',
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 151 FR 23: type, title, status, code, start and end, total with currency and the trip name.
async function tripBooking(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripBooking.findUnique({
    include: { trip: { select: { name: true, owner: true, owner_id: true } } },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_BOOKING,
    fields: {
      code: row.confirmation_code,
      currency: row.currency,
      end: row.end_date ? day(row.end_date) : null,
      kind: row.kind,
      start: day(row.start_date),
      status: row.status,
      title: row.title,
      total: row.total_amount === null ? null : Number(row.total_amount),
      trip: row.trip.name,
    },
    label: row.title,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 152 FR 25: name, extension, size and the booking title; never the file, its key or its URL.
async function tripBookingAttachment(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripBookingAttachment.findUnique({
    include: {
      booking: { select: { start_date: true, title: true } },
      trip: { select: { owner: true, owner_id: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.booking.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_BOOKING_ATTACHMENT,
    fields: {
      bookingTitle: row.booking.title,
      extension: row.extension,
      name: row.name,
      sizeBytes: row.size_bytes,
    },
    label: `${row.name}.${row.extension}`,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 150 FR 24: date, city name, title and trip name.
async function tripItineraryDay(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripItineraryDay.findUnique({
    include: {
      destination: { select: { name: true } },
      trip: { select: { name: true, owner: true, owner_id: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_ITINERARY_DAY,
    fields: {
      city: row.destination?.name ?? null,
      date: day(row.date),
      title: row.title,
      trip: row.trip.name,
    },
    label: row.title ?? row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 159 FR 32: the share of one target: state, mode, people (names as the trip shows them).
async function tripExpenseShare(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripExpenseShare.findUnique({
    include: {
      guestExpense: { select: { description: true } },
      people: {
        include: { traveler: { include: { user: { select: { name: true } } } } },
        orderBy: { traveler: { position: 'asc' } },
      },
      trip: { select: { name: true, owner: true, owner_id: true, start_date: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.trip.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_EXPENSE_SHARE,
    fields: {
      kind: row.target_kind,
      mode: row.mode,
      people: row.people.map((item) => item.traveler.user?.name ?? item.traveler.name),
      state: row.state,
      trip: row.trip.name,
    },
    label: row.guestExpense?.description ?? row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 159 FR 32: description, payer, amount and currency.
async function tripGuestExpense(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.tripGuestExpense.findUnique({
    include: {
      payer: { select: { name: true } },
      trip: { select: { name: true, owner: true, owner_id: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    amountCents: Number(row.amount_brl),
    bookingDate: day(row.date),
    currency: 'BRL',
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_GUEST_EXPENSE,
    fields: {
      amount: Number(row.amount),
      currency: row.currency,
      date: day(row.date),
      description: row.description,
      paidBy: row.payer.name,
      trip: row.trip.name,
    },
    label: row.description,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

// Spec 159 FR 32: the guest groups of a trip replaced as one entry (keyed by the trip id).
async function tripSplitGroups(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.trip.findUnique({
    include: {
      splitGroups: {
        include: { travelers: { include: { user: { select: { name: true } } } } },
        orderBy: { position: 'asc' },
      },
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
    entityType: ActivityEntityType.TRIP_SPLIT_GROUP,
    fields: {
      groups: row.splitGroups.map(
        (group) =>
          `${group.name}: ${group.travelers.map((item) => item.user?.name ?? item.name).join(', ')}`,
      ),
      trip: row.name,
    },
    label: row.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 160 FR 31: who paid whom, how much and the finance mode; the finance row is part of the same entry.
async function tripSettlement(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.tripSettlement.findUnique({
    include: { trip: { select: { name: true, owner: true, owner_id: true } } },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  const account = row.transaction_id
    ? await client.financialTransaction.findUnique({
        select: { account: { select: { name: true } }, paid: true, value: true },
        where: { id: row.transaction_id },
      })
    : null;

  return {
    amountCents: Number(row.amount_brl),
    bookingDate: day(row.date),
    currency: 'BRL',
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_SETTLEMENT,
    fields: {
      account: account?.account?.name ?? null,
      amount: Number(row.amount),
      currency: row.currency,
      date: day(row.date),
      financeMode: row.finance_mode,
      kind: row.kind,
      note: row.note,
      trip: row.trip.name,
    },
    label: row.trip.name,
    modules: TRAVEL,
    owners: [await ownerRef(client, row.trip.owner, row.trip.owner_id)],
  };
}

export const TRAVEL_SNAPSHOTS: Partial<Record<ActivityEntityType, SnapshotReader>> = {
  [ActivityEntityType.TRIP]: trip,
  [ActivityEntityType.TRIP_BOOKING]: tripBooking,
  [ActivityEntityType.TRIP_BOOKING_ATTACHMENT]: tripBookingAttachment,
  [ActivityEntityType.TRIP_BUDGET]: tripBudget,
  [ActivityEntityType.TRIP_CHECKLIST_ITEM]: tripChecklistItem,
  [ActivityEntityType.TRIP_CHECKLIST_TEMPLATE]: tripChecklistTemplate,
  [ActivityEntityType.TRIP_CURRENCY_PLAN]: tripCurrencyPlan,
  [ActivityEntityType.TRIP_EXPENSE_SHARE]: tripExpenseShare,
  [ActivityEntityType.TRIP_GUEST_EXPENSE]: tripGuestExpense,
  [ActivityEntityType.TRIP_ITINERARY_DAY]: tripItineraryDay,
  [ActivityEntityType.TRIP_ITINERARY_ITEM]: tripItineraryItem,
  [ActivityEntityType.TRIP_PACKING_ITEM]: tripPackingItem,
  [ActivityEntityType.TRIP_PACKING_TEMPLATE]: tripPackingTemplate,
  [ActivityEntityType.TRIP_PLACE]: tripPlace,
  [ActivityEntityType.TRIP_PLACE_CATEGORY]: tripPlaceCategory,
  [ActivityEntityType.TRIP_SAVINGS_GOAL]: tripSavingsGoal,
  [ActivityEntityType.TRIP_SETTLEMENT]: tripSettlement,
  [ActivityEntityType.TRIP_SPLIT_GROUP]: tripSplitGroups,
};

import { Inject } from '@nestjs/common';

import { FindTripRowsInput } from '@finance/application/dto/TripLink';
import { findTripProjections } from '@finance/application/service/TripProjections';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { ProjectedOccurrence } from '@finance/domain/entity/ProjectedOccurrence';
import {
  TripApproxTotals,
  TripCurrencyTotal,
  TripExpenseItem,
  TripGroupType,
  TripRow,
} from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import { IFinanceTripRepository } from '@finance/domain/repository';
import {
  buildTripExpenseItems,
  pageTripExpenseItems,
} from '@finance/domain/service/TripExpenseItems';
import { canReadRow, canUnlinkRow } from '@finance/domain/service/TripLinkRules';
import {
  computeApproxTotals,
  computeTripTotals,
  fxNeedsOf,
} from '@finance/domain/service/TripTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// An item as the trip shows it. Another member's personal row never carries its account or card (section 4).
export interface FindTripRowsResult {
  approx: TripApproxTotals;
  categories: TripCategoryLookup[];
  count: number;
  items: TripExpenseView[];
  nextCursor: null | string;
  totals: TripCurrencyTotal[];
}
export interface TripCategoryLookup {
  color: string;
  icon: string;
  id: string;
  name: string;
}
export interface TripExpenseView extends Omit<TripExpenseItem, 'owner' | 'ownerId'> {
  canOpen: boolean;
  canRemove: boolean;
  payerUserId?: string;
  personal?: true;
}

// Spec 144 rules 16 to 19: the rows of the trip as list items (a split and a transfer are one item), one page of 30, the
// count and the totals per currency over every row. The trip was authorized by the caller.
export class FindTripRowsUseCase implements UseCaseWithParams<
  FindTripRowsInput,
  FindTripRowsResult
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
    @Inject(GetProjectionsUseCase)
    private readonly getProjectionsUseCase: GetProjectionsUseCase,
  ) {}

  async execute(params: FindTripRowsInput): Promise<FindTripRowsResult> {
    const rows = await this.tripRepository.findRows(params.trip.id);
    const projections = await findTripProjections(this.getProjectionsUseCase, params);
    const everything = [...buildTripExpenseItems(rows), ...projections.map(toProjectedItem)].sort(
      (a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)),
    );
    const estimated = params.estimatedOnly
      ? everything.filter((item) => item.estimated)
      : everything;
    const all = estimated.filter(
      (item) =>
        (!params.date || item.date === params.date) &&
        matchesPhase(item, params) &&
        matchesBooking(item, params) &&
        matchesCategories(item, params),
    );
    const page = pageTripExpenseItems(all, params.cursor);
    const actor = { userId: params.actorUserId };
    const archived = params.accessibleOwners.some(
      (access) =>
        access.archived &&
        access.owner === params.trip.owner &&
        access.ownerId === params.trip.ownerId,
    );
    const items = page.items.map(({ owner, ownerId, ...item }): TripExpenseView => {
      const target = { owner, ownerId };
      const readable = canReadRow(actor, params.accessibleOwners, target);

      if (readable) {
        return { ...item, canOpen: true, canRemove: !archived && canUnlinkRow(actor, target) };
      }

      const rest = { ...item };

      delete rest.sourceName;

      return {
        ...rest,
        canOpen: false,
        canRemove: false,
        ...(owner === OwnerType.USER ? { payerUserId: ownerId, personal: true as const } : {}),
      };
    });

    const approx = await this.approxOf(rows, params);

    return {
      approx,
      categories: categoriesOf(rows, projections, items),
      count: all.length,
      items,
      nextCursor: page.nextCursor,
      totals: computeTripTotals(
        rows,
        null,
        projections.map((item) => ({
          currency: item.currency,
          value: (item.type === TransactionType.EXPENSE ? 1 : -1) * item.value,
        })),
        params.wallet,
      ),
    };
  }

  // Spec 145 rule 21: the stored rate of each foreign (currency, date) comes from ONE batched read, only when needed.
  private async approxOf(rows: TripRow[], params: FindTripRowsInput): Promise<TripApproxTotals> {
    const needs = fxNeedsOf(rows, params.wallet);
    const found = needs.length > 0 && params.resolveRates ? await params.resolveRates(needs) : [];
    const rates = new Map(found.map((entry) => [`${entry.currency}|${entry.date}`, entry.rate]));

    return computeApproxTotals(
      rows,
      (currency, date) => rates.get(`${currency}|${date}`) ?? null,
      params.wallet,
    );
  }
}

// Spec 146 FR 18: a budget line shows its own categories; Others shows what is in no line (rows without category too).
function matchesBooking(
  item: Pick<TripExpenseItem, 'bookingId'>,
  filter: Pick<FindTripRowsInput, 'bookingId'>,
): boolean {
  if (!filter.bookingId) {
    return true;
  }
  if (filter.bookingId === 'NONE') {
    return !item.bookingId;
  }

  return item.bookingId === filter.bookingId;
}
function matchesCategories(
  item: TripExpenseItem,
  filter: Pick<FindTripRowsInput, 'categoryIds' | 'excludeCategoryIds'>,
): boolean {
  if (filter.categoryIds) {
    return filter.categoryIds.includes(item.categoryId);
  }
  if (filter.excludeCategoryIds) {
    return !item.categoryId || !filter.excludeCategoryIds.includes(item.categoryId);
  }

  return true;
}

// Spec 148 FR 20: before the start, inside the dates or after the end.
function matchesPhase(
  item: TripExpenseItem,
  params: Pick<FindTripRowsInput, 'phase' | 'trip'>,
): boolean {
  switch (params.phase) {
    case 'AFTER':
      return item.date > params.trip.endDate;
    case 'BEFORE':
      return item.date < params.trip.startDate;
    case 'DURING':
      return item.date >= params.trip.startDate && item.date <= params.trip.endDate;
    default:
      return true;
  }
}

// The categories of the items served (name, color and icon travel with the row, whoever owns the category).
function categoriesOf(
  rows: TripRow[],
  projections: ProjectedOccurrence[],
  items: TripExpenseView[],
): TripCategoryLookup[] {
  const wanted = new Set(items.map((item) => item.categoryId));
  const found = new Map<string, TripCategoryLookup>();

  for (const row of rows) {
    if (wanted.has(row.categoryId) && !found.has(row.categoryId)) {
      found.set(row.categoryId, {
        color: row.categoryIconColor,
        icon: row.categoryIcon,
        id: row.categoryId,
        name: row.categoryName,
      });
    }
  }

  for (const item of projections) {
    if (wanted.has(item.category.id) && !found.has(item.category.id)) {
      found.set(item.category.id, {
        color: item.category.iconColor,
        icon: item.category.icon,
        id: item.category.id,
        name: item.category.name,
      });
    }
  }

  return [...found.values()];
}
function toProjectedItem(item: ProjectedOccurrence): TripExpenseItem {
  return {
    categoryId: item.category.id,
    currency: item.currency,
    date: item.date,
    description: item.description,
    groupId: item.recurrenceId,
    groupType: TripGroupType.RECURRENCE,
    id: `${item.recurrenceId}:${item.occurrenceNumber}`,
    kind: item.type,
    occurrence: { number: item.occurrenceNumber },
    owner: item.owner,
    ownerId: item.ownerId,
    projected: true,
    ...((item.account?.name ?? item.creditCard?.title)
      ? { sourceName: (item.account?.name ?? item.creditCard?.title) as string }
      : {}),
    value: item.value,
  };
}

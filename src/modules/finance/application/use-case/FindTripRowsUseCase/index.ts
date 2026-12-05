import { Inject } from '@nestjs/common';

import { FindTripRowsInput } from '@finance/application/dto/TripLink';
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
    const projections = await this.findProjections(params);
    const everything = [...buildTripExpenseItems(rows), ...projections.map(toProjectedItem)].sort(
      (a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)),
    );
    const all = params.estimatedOnly ? everything.filter((item) => item.estimated) : everything;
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
      ),
    };
  }

  // Spec 145 rule 21: the stored rate of each foreign (currency, date) comes from ONE batched read, only when needed.
  private async approxOf(rows: TripRow[], params: FindTripRowsInput): Promise<TripApproxTotals> {
    const needs = fxNeedsOf(rows);
    const found = needs.length > 0 && params.resolveRates ? await params.resolveRates(needs) : [];
    const rates = new Map(found.map((entry) => [`${entry.currency}|${entry.date}`, entry.rate]));

    return computeApproxTotals(rows, (currency, date) => rates.get(`${currency}|${date}`) ?? null);
  }

  // Rule 17: the occurrences of the linked series that are not rows yet (the months after the current one) up to the
  // end of the trip, at most 12 months. Only series the caller reads are projected.
  private async findProjections(params: FindTripRowsInput): Promise<ProjectedOccurrence[]> {
    const from = params.today.slice(0, 7);
    const last = params.trip.endDate.slice(0, 7);

    if (last < from) {
      return [];
    }

    const to = monthsAfter(from, 11) < last ? monthsAfter(from, 11) : last;
    const found = await this.getProjectionsUseCase.execute({
      accessibleOwners: params.accessibleOwners,
      filter: { tripId: params.trip.id },
      from,
      to,
      today: params.today,
    });

    return found.filter(
      (item) => item.date <= params.trip.endDate && item.transferSide === undefined,
    );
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
function monthsAfter(month: string, count: number): string {
  const [year, value] = month.split('-').map(Number);
  const index = year * 12 + (value - 1) + count;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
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

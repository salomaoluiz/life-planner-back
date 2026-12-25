import {
  ROUTINE_STOCK_LINK_LIMIT,
  ROUTINE_STOCK_MAX_QUANTITY,
  RoutineErrorCode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

export interface AssertedLink {
  itemId: string;
  quantity: number;
  unit: LinkUnit;
}
export interface LinkInput {
  itemId: string;
  quantity: number | string;
}
export interface LinkItemFacts {
  owner: string;
  ownerId: string;
  unit: LinkUnit;
}
export type LinkUnit = 'kilogram' | 'liter' | 'unit';

const MILLI = 1000;

// Pure copy of the stock `quantityError` (the modules never import each other; a parity test keeps them equal).
export function linkQuantityError(unit: string, quantity: number): string | undefined {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return 'Quantity must be greater than zero';
  }

  if (quantity > ROUTINE_STOCK_MAX_QUANTITY) {
    return 'Quantity is too large';
  }

  if (unit === 'unit') {
    return Number.isInteger(quantity) ? undefined : 'Unit quantities must be whole numbers';
  }

  return Math.abs(quantity * MILLI - Math.round(quantity * MILLI)) > 1e-6
    ? 'Quantities accept up to 3 decimals'
    : undefined;
}
// The wire quantity (a decimal string or a number) as a number; anything else is NaN and fails the quantity check.
export function normalizeQuantity(quantity: number | string): number {
  if (typeof quantity === 'number') {
    return quantity;
  }

  return /^\d+(\.\d+)?$/.test(quantity.trim()) ? Number(quantity) : Number.NaN;
}
// Order of the checks: limit, duplicates, not found, not in the owner, quantity.
export function assertLinks(
  links: LinkInput[],
  items: Map<string, LinkItemFacts>,
  routineOwner: { id: string; type: string },
): AssertedLink[] {
  if (links.length > ROUTINE_STOCK_LINK_LIMIT) {
    throw new RoutineError(
      RoutineErrorCode.STOCK_LINK_LIMIT,
      `A task takes at most ${ROUTINE_STOCK_LINK_LIMIT} stock items`,
    );
  }

  if (new Set(links.map((link) => link.itemId)).size !== links.length) {
    throw new RoutineError(RoutineErrorCode.STOCK_LINK_DUPLICATE, 'A stock item is linked twice');
  }

  for (const link of links) {
    if (!items.has(link.itemId)) {
      throw new RoutineError(RoutineErrorCode.STOCK_ITEM_NOT_FOUND, 'Stock item not found');
    }
  }

  for (const link of links) {
    const item = items.get(link.itemId) as LinkItemFacts;

    if (item.owner !== routineOwner.type || item.ownerId !== routineOwner.id) {
      throw new RoutineError(
        RoutineErrorCode.STOCK_ITEM_NOT_IN_OWNER,
        'The stock item belongs to another owner',
      );
    }
  }

  return links.map((link) => {
    const item = items.get(link.itemId) as LinkItemFacts;
    const quantity = normalizeQuantity(link.quantity);
    const error = linkQuantityError(item.unit, quantity);

    if (error) {
      throw new RoutineError(RoutineErrorCode.STOCK_QUANTITY_INVALID, error);
    }

    return { itemId: link.itemId, quantity, unit: item.unit };
  });
}

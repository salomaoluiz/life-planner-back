import { RoutineLinkUnit, RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import {
  ConsumptionSkipReason,
  RoutineErrorCode,
  RoutineMarkStatus,
  RoutineStockMode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  linkQuantityError,
  normalizeQuantity,
} from '@routine/domain/service/RoutineStockLinkRules';

export interface ConsumptionChoice {
  itemId: string;
  quantity?: number | string;
  skip?: boolean;
}
export interface MarkConsumptionInput {
  after: RoutineMarkStatus;
  before: null | RoutineMarkStatus;
  consumption?: ConsumptionChoice[];
  existingGestureId: null | string;
  links: RoutineTaskStockLink[];
  newGestureId: () => string;
  // Kept for the callers: the quantities are the link quantities unless the body overrides them (FR 8 and 9).
  stockMode: RoutineStockMode;
}
export interface MarkConsumptionResult {
  consumes: { itemId: string; linkUnit: RoutineLinkUnit; quantity: number }[];
  // `undefined` keeps the stored gesture, `null` clears it, a string stores it.
  gestureId: null | string | undefined;
  revertGestureId: null | string;
  skipped: { itemId: string; reason: Extract<ConsumptionSkipReason, 'USER'> }[];
}

const EMPTY: MarkConsumptionResult = {
  consumes: [],
  gestureId: undefined,
  revertGestureId: null,
  skipped: [],
};

function validate(choices: ConsumptionChoice[], links: RoutineTaskStockLink[]): void {
  for (const choice of choices) {
    const link = links.find((candidate) => candidate.itemId === choice.itemId);

    if (!link) {
      throw new RoutineError(
        RoutineErrorCode.CONSUMPTION_ITEM_NOT_LINKED,
        'The item is not linked to this task',
      );
    }

    if (choice.quantity !== undefined && !choice.skip) {
      const error = linkQuantityError(link.unit, normalizeQuantity(choice.quantity));

      if (error) {
        throw new RoutineError(RoutineErrorCode.STOCK_QUANTITY_INVALID, error);
      }
    }
  }
}

// Spec 186 (FR 6-9): what a write of a mark does to the stock. Only the transition into DONE consumes; DONE -> DONE touches
// nothing and keeps the stored gesture; DONE -> SKIPPED reverts the stored gesture and clears it. The body is validated even
// when nothing is consumed, so a wrong item is always a 422. PAUSED and MISSING are decided later by the stock use case.
export function plan(input: MarkConsumptionInput): MarkConsumptionResult {
  const { after, before, consumption, existingGestureId, links, newGestureId } = input;

  validate(consumption ?? [], links);

  if (before === RoutineMarkStatus.DONE && after === RoutineMarkStatus.SKIPPED) {
    return { ...EMPTY, gestureId: null, revertGestureId: existingGestureId };
  }

  if (before === RoutineMarkStatus.DONE || after !== RoutineMarkStatus.DONE) {
    return EMPTY;
  }

  const consumes: MarkConsumptionResult['consumes'] = [];
  const skipped: MarkConsumptionResult['skipped'] = [];

  for (const link of links) {
    const choice = consumption?.find((candidate) => candidate.itemId === link.itemId);

    if (choice?.skip) {
      skipped.push({ itemId: link.itemId, reason: 'USER' });
      continue;
    }

    consumes.push({
      itemId: link.itemId,
      linkUnit: link.unit,
      quantity: choice?.quantity === undefined ? link.quantity : normalizeQuantity(choice.quantity),
    });
  }

  return {
    consumes,
    gestureId: consumes.length > 0 ? newGestureId() : undefined,
    revertGestureId: null,
    skipped,
  };
}

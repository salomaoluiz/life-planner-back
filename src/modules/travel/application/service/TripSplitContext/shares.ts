import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { SplitFinanceInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { ShareTargetRef, TripShareEntity } from '@travel/domain/entity/TripSplitEntity';
import { TripShareTargetKind } from '@travel/domain/enum';
import { ShareRefusal } from '@travel/domain/service/ShareAllocation';
import { ViewTarget } from '@travel/domain/service/TripSplitView';

// FR 12: a transfer (or a row of it) can never be shared; an unknown id is not linked to this trip (404).
export function findShareTarget(input: SplitFinanceInput, ref: ShareTargetRef): ViewTarget {
  const target = input.targets.find((item) => item.kind === ref.kind && item.id === ref.id);

  if (target) {
    return target;
  }
  if (input.blocked.includes(ref.id)) {
    throw tripRefusal('SHARE_TARGET_NOT_ALLOWED', 'This item cannot be split');
  }

  throw new NotFoundException();
}
// FR 11: a split is shared whole or by part, never both.
export function assertNoSplitConflict(
  input: SplitFinanceInput,
  target: ViewTarget,
  shares: TripShareEntity[],
): void {
  const shared = new Set(shares.map((share) => `${share.target.kind}:${share.target.id}`));

  if (target.kind === TripShareTargetKind.SPLIT) {
    const hasPart = input.targets.some(
      (item) => item.parentSplitId === target.id && shared.has(`${item.kind}:${item.id}`),
    );

    if (hasPart) {
      throw conflict();
    }
  }
  if (target.parentSplitId && shared.has(`${TripShareTargetKind.SPLIT}:${target.parentSplitId}`)) {
    throw conflict();
  }
}

function conflict(): UnprocessableEntityException {
  return tripRefusal('SHARE_SPLIT_CONFLICT', 'A split is shared whole or by part, not both');
}
// A share of a finance target that is no longer linked to the trip (FR 29).
export function orphanRefs(input: SplitFinanceInput): ShareTargetRef[] {
  return input.targets.map((target) => ({ id: target.id, kind: target.kind }));
}

const REFUSAL_MESSAGES = {
  SHARE_AMOUNTS_MISMATCH: 'The amounts must add up to the expense',
  SHARE_NO_PARTICIPANTS: 'Choose at least one person',
  SHARE_TRAVELER_INVALID: 'This person is not a traveler of the trip',
} as const;

// FR 8: 422 with the code, and `expected`/`actual` when the amounts do not close.
export function shareRefusal(refusal: ShareRefusal): UnprocessableEntityException {
  return new UnprocessableEntityException({
    ...('actual' in refusal ? { actual: refusal.actual, expected: refusal.expected } : {}),
    code: refusal.code,
    message: REFUSAL_MESSAGES[refusal.code],
    statusCode: 422,
  });
}

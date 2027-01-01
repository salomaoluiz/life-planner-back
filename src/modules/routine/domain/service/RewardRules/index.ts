import { ROUTINE_REWARD_LIMITS, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { nameKey as plainNameKey } from '@routine/domain/service/RoutineRules';

export interface RewardInput {
  description?: null | string;
  name: string;
  points: number;
}

// The boundary (Zod) answers a 400 first; this is the rule the use cases rely on.
export function assertReward(input: RewardInput): void {
  const name = input.name.trim();
  const description = input.description?.trim() ?? '';

  if (name.length < 1 || name.length > ROUTINE_REWARD_LIMITS.nameLength) {
    throw new Error('The reward name is 1-60 characters');
  }

  if (
    !Number.isInteger(input.points) ||
    input.points < ROUTINE_REWARD_LIMITS.pointsMin ||
    input.points > ROUTINE_REWARD_LIMITS.pointsMax
  ) {
    throw new Error('The reward points are 1-100000');
  }

  if (description.length > ROUTINE_REWARD_LIMITS.descriptionLength) {
    throw new Error('The reward description is at most 200 characters');
  }
}
// Spec 189 FR 12: at most 50 active rewards per family.
export function assertActiveCount(active: number): void {
  if (active >= ROUTINE_REWARD_LIMITS.active) {
    throw new RoutineError(RoutineErrorCode.REWARD_LIMIT, 'The family has 50 active rewards', {
      limit: String(ROUTINE_REWARD_LIMITS.active),
    });
  }
}
// Accent-, case- and spacing-insensitive key of a reward name ("  Café  da Manhã " == "cafe da manha").
export function nameKey(name: string): string {
  return plainNameKey(name).replace(/\s+/g, ' ');
}
// A blank description is no description.
export function normalizeDescription(description: null | string | undefined): null | string {
  const text = description?.trim() ?? '';

  return text === '' ? null : text;
}

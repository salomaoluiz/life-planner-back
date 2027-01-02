import { COMMENT_LIMIT_PER_OCCURRENCE, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 190 FR 8-9: who can edit, which mentions are allowed and the limit per occurrence.
export function canEdit(input: {
  authorId: null | string;
  readOnly: boolean;
  viewerId: string;
}): boolean {
  return !input.readOnly && input.authorId !== null && input.authorId === input.viewerId;
}
// The mentions that count: the author is dropped; personal routines take none; every token must be an accepted member.
export function assertMentions(input: {
  acceptedMemberIds: ReadonlySet<string>;
  authorId: string;
  mentions: string[];
  ownerType: OwnerType;
}): string[] {
  const others = input.mentions.filter((id) => id !== input.authorId);

  if (input.ownerType === OwnerType.USER && input.mentions.length > 0) {
    throw new RoutineError(
      RoutineErrorCode.MENTION_NOT_ALLOWED,
      'Personal routines have no mentions',
    );
  }

  if (others.some((id) => !input.acceptedMemberIds.has(id))) {
    throw new RoutineError(
      RoutineErrorCode.MENTION_NOT_ALLOWED,
      'Only accepted family members can be mentioned',
    );
  }

  return others;
}
export function assertLimit(count: number): void {
  if (count >= COMMENT_LIMIT_PER_OCCURRENCE) {
    throw new RoutineError(
      RoutineErrorCode.COMMENT_LIMIT,
      'The occurrence reached the comment limit',
    );
  }
}

export const CommentRules = { assertLimit, assertMentions, canEdit };

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 190 FR 17: the mentioned accepted members plus the occurrence owner, minus the author. Personal routines notify nobody;
// "any member" and "several" tasks have no owner, so only the mentioned are notified.
export function recipients(input: {
  acceptedMemberIds: ReadonlySet<string>;
  authorId: string;
  mentions: string[];
  occurrenceOwnerId: null | string;
  ownerType: OwnerType;
}): { mentioned: boolean; userId: string }[] {
  if (input.ownerType === OwnerType.USER) {
    return [];
  }

  const mentioned = new Set(input.mentions);
  const ids = new Set(input.mentions);

  if (input.occurrenceOwnerId !== null) {
    ids.add(input.occurrenceOwnerId);
  }

  return Array.from(ids)
    .filter((id) => id !== input.authorId && input.acceptedMemberIds.has(id))
    .map((userId) => ({ mentioned: mentioned.has(userId), userId }));
}

export const CommentRecipients = { recipients };

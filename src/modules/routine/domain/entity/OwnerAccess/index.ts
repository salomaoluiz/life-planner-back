import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface OwnerAccess {
  // Spec 042: the family is archived (read-only for everyone); absent means writable.
  archived?: boolean;
  owner: OwnerType;
  ownerId: string;
}

export function hasOwnerAccess(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): boolean {
  return accessibleOwners.some(
    (access) => access.owner === target.owner && access.ownerId === target.ownerId,
  );
}

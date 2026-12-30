import { ForbiddenException, Inject } from '@nestjs/common';

import { GetSwapRequestsInput, GetSwapRequestsSchema } from '@routine/application/dto/Swap';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineSwapStatus, SWAP_FEEDBACK_HOURS } from '@routine/domain/enum';
import { IRoutineSwapRepository } from '@routine/domain/repository';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { isIncoming, nobodyLeft } from '@routine/domain/service/SwapView';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface SwapRequestsData {
  incoming: RoutineSwapRequestEntity[];
  // The ids of the viewer's open-to-the-family requests that every eligible member dismissed.
  nobodyLeft: Set<string>;
  outgoing: RoutineSwapRequestEntity[];
}

// Spec 177 FR 20 and decision 6: the lazy expiry (one UPDATE) then one joined read; member lists are only loaded for the
// viewer's own open requests to the family.
export class GetSwapRequestsUseCase implements UseCaseWithParams<
  GetSwapRequestsInput,
  SwapRequestsData
> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(params: GetSwapRequestsInput): Promise<SwapRequestsData> {
    const input = validate(GetSwapRequestsSchema, params);
    const { userId } = input;

    return withRoutineErrors(async () => {
      const families = input.accessibleOwners.filter((access) => access.owner === OwnerType.FAMILY);
      const readable =
        input.familyId === undefined
          ? families
          : families.filter((access) => access.ownerId === input.familyId);

      if (input.familyId !== undefined && readable.length === 0) {
        throw new ForbiddenException();
      }

      const familyIds = readable.map((access) => access.ownerId);
      const archived = new Set(
        readable.filter((access) => access.archived).map((access) => access.ownerId),
      );
      const now = input.now ?? new Date();
      const since = new Date(now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000);

      await this.swaps.expireDueForFamilies(familyIds, now);

      const { dismissed, requests } = await this.swaps.findRequestsForFamilies({
        familyIds,
        since,
        userId,
      });
      const incoming = requests
        .filter(
          (request) =>
            !archived.has(request.familyId) &&
            isIncoming(request, {
              dismissedBy: dismissed.get(request.id) ?? [],
              now,
              viewerId: userId,
            }),
        )
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime() || a.id.localeCompare(b.id));
      const outgoing = requests
        .filter((request) => {
          if (request.requesterId !== userId) {
            return false;
          }

          if (effectiveStatus(request, now) === RoutineSwapStatus.OPEN) {
            return true;
          }

          return (
            (request.status === RoutineSwapStatus.ACCEPTED ||
              request.status === RoutineSwapStatus.REFUSED) &&
            request.resolvedAt !== null &&
            request.resolvedAt.getTime() >= since.getTime()
          );
        })
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime() || a.id.localeCompare(b.id));
      const result = new Set<string>();
      const members = new Map<string, string[]>();

      for (const request of outgoing) {
        if (request.status !== RoutineSwapStatus.OPEN || request.targetUserId !== null) {
          continue;
        }

        if (!members.has(request.familyId)) {
          members.set(request.familyId, await input.loadMemberIds(request.familyId));
        }

        if (
          nobodyLeft(request, {
            dismissedBy: dismissed.get(request.id) ?? [],
            memberIds: members.get(request.familyId) ?? [],
          })
        ) {
          result.add(request.id);
        }
      }

      return { incoming, nobodyLeft: result, outgoing };
    });
  }
}

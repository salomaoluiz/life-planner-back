import { Inject, Injectable } from '@nestjs/common';

import { DeleteAccountInput } from '@api/user/v1/dto/delete-account.dto';
import { OWNED_RECORDS_PURGES, OwnedRecordsPurgeEntry } from '@api/user/v1/owned-records-purges';
import { GetOwnedFamilyIdsUseCase } from '@family/application/use-case/GetOwnedFamilyIdsUseCase';
import { GetUserFamilyIdsUseCase } from '@family/application/use-case/GetUserFamilyIdsUseCase';
import { RemoveUserFromFamiliesUseCase } from '@family/application/use-case/RemoveUserFromFamiliesUseCase';
import { DetachCategoryCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachCategoryCreatorFromFamilyUseCase';
import { DetachTagCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachTagCreatorFromFamilyUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { DeleteUserRedemptionsUseCase } from '@routine/application/use-case/DeleteUserRedemptionsUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { clockIn, resolveTimeZone } from '@routine/domain/service/LocalDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { TriggerTripAttachmentSweepUseCase } from '@travel/application/use-case/TriggerTripAttachmentSweepUseCase';
import { ConfirmUserEmailUseCase } from '@user/application/use-case/ConfirmUserEmailUseCase';
import { DeleteUserUseCase } from '@user/application/use-case/DeleteUserUseCase';

@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly confirmUserEmailUseCase: ConfirmUserEmailUseCase,
    private readonly db: Database,
    private readonly convertMemberTravelersToGuestsUseCase: ConvertMemberTravelersToGuestsUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
    private readonly deleteUserRedemptionsUseCase: DeleteUserRedemptionsUseCase,
    private readonly detachCategoryCreatorFromFamilyUseCase: DetachCategoryCreatorFromFamilyUseCase,
    private readonly detachTagCreatorFromFamilyUseCase: DetachTagCreatorFromFamilyUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly getOwnedFamilyIdsUseCase: GetOwnedFamilyIdsUseCase,
    private readonly getUserFamilyIdsUseCase: GetUserFamilyIdsUseCase,
    @Inject('ILogger') private readonly logger: ILogger,
    @Inject(OWNED_RECORDS_PURGES) private readonly purges: OwnedRecordsPurgeEntry[],
    private readonly removeRoutineAssigneesByMemberUseCase: RemoveRoutineAssigneesByMemberUseCase,
    private readonly removeUserFromFamiliesUseCase: RemoveUserFromFamiliesUseCase,
    private readonly triggerTripAttachmentSweepUseCase: TriggerTripAttachmentSweepUseCase,
  ) {}

  // No cross-module transaction yet (deferred decision): every step is idempotent and the user row goes last,
  // so a failure leaves the account in place and a retry finishes the job. Steps run one after the other on purpose.
  async deleteAccount(userId: string, input: DeleteAccountInput): Promise<void> {
    const user = await this.confirmUserEmailUseCase.execute({ email: input.email, id: userId });
    const familyIds = await this.getOwnedFamilyIdsUseCase.execute(userId);
    const owners = [
      { owner: OwnerType.USER, ownerId: userId },
      ...familyIds.map((ownerId) => ({ owner: OwnerType.FAMILY, ownerId })),
    ];

    // Spec 038 FR 14: every family the user belongs to keeps its own copy of their All categories BEFORE the purge,
    // otherwise deleting the Personal categories would hit the records those families still hold.
    const memberFamilyIds = await this.getUserFamilyIdsUseCase.execute(userId);
    // Spec 175 FR 15: the day of the leaving user (their preferences still exist: the user row goes last).
    const { preferences } = await this.getNotificationPreferencesUseCase.execute({ userId });
    const today = clockIn(resolveTimeZone(preferences.timeZone), new Date()).today;
    // Spec 189 section 4: their open reward requests go first, so the closed ones keep their snapshot names with null ids.
    await this.deleteUserRedemptionsUseCase.execute({ userId });
    for (const familyId of memberFamilyIds) {
      await this.detachCategoryCreatorFromFamilyUseCase.execute({ familyId, userId });
      // Spec 043 §4: same for their All tags.
      await this.detachTagCreatorFromFamilyUseCase.execute({ familyId, userId });
      // Spec 143 section 4: their traveler rows in the family trips become guests (same ids, their name).
      await this.convertMemberTravelersToGuestsUseCase.execute({ familyId, userId });
      // Spec 175 FR 15: their rotations are re-anchored (and assignee rows removed) BEFORE the purge and the user row.
      // Spec 177 FR 18: the assignee rows, the rotation anchors, the swap requests, the dismissals and the overrides of the
      // leaver go in ONE transaction (the call is a set of statements that must not stop half way).
      await this.db.runInTransaction(async () =>
        this.removeRoutineAssigneesByMemberUseCase.execute({ familyId, today, userId }),
      );
    }

    const purged: Record<string, number> = {};
    for (const { module } of this.purges) {
      purged[module] = 0;
    }
    for (const owner of owners) {
      for (const { module, purge } of this.purges) {
        purged[module] += await purge.execute(owner);
      }
    }

    const removed = await this.removeUserFromFamiliesUseCase.execute({
      email: user.email,
      userId,
    });
    await this.deleteUserUseCase.execute({ id: userId });
    // Spec 152 FR 18: the files of their trips are removed by one sweep run in the background.
    await this.triggerTripAttachmentSweepUseCase.execute();

    // Only the user id and counts: never the email, names or record contents.
    this.logger.log(LogLevel.INFO, 'Account deleted', {
      families: removed.families,
      memberships: removed.memberships,
      module: 'AccountDeletionService',
      purged,
      userId,
    });
  }
}

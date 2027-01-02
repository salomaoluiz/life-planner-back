import { Inject, Injectable } from '@nestjs/common';

import {
  FamilyInvitePreviewOutput,
  FamilyMemberOutput,
  InviteFamilyMemberInput,
  InviteFamilyMemberOutput,
} from '@api/family-member/v1/dto/family-member.dto';
import { FamilyMemberUseCaseOutput } from '@family/application/dto/FamilyMemberOutput';
import { AcceptFamilyInviteUseCase } from '@family/application/use-case/AcceptFamilyInviteUseCase';
import { DeleteFamilyMemberUseCase } from '@family/application/use-case/DeleteFamilyMemberUseCase';
import { GetFamilyInvitePreviewUseCase } from '@family/application/use-case/GetFamilyInvitePreviewUseCase';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { InviteFamilyMemberUseCase } from '@family/application/use-case/InviteFamilyMemberUseCase';
import { AddFamilyToCategoryScopesUseCase } from '@finance/application/use-case/AddFamilyToCategoryScopesUseCase';
import { AddFamilyToTagScopesUseCase } from '@finance/application/use-case/AddFamilyToTagScopesUseCase';
import { DetachCategoryCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachCategoryCreatorFromFamilyUseCase';
import { DetachTagCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachTagCreatorFromFamilyUseCase';
import { RemoveFamilyAccountFavoritesUseCase } from '@finance/application/use-case/RemoveFamilyAccountFavoritesUseCase';
import { UnlinkUserRowsFromFamilyRoutinesUseCase } from '@finance/application/use-case/UnlinkUserRowsFromFamilyRoutinesUseCase';
import { UnlinkUserRowsFromFamilyTripsUseCase } from '@finance/application/use-case/UnlinkUserRowsFromFamilyTripsUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { RemoveFamilyNotificationsUseCase } from '@notification/application/use-case/RemoveFamilyNotificationsUseCase';
import { CancelMemberRedemptionsUseCase } from '@routine/application/use-case/CancelMemberRedemptionsUseCase';
import { DeleteMemberCommentReadsUseCase } from '@routine/application/use-case/DeleteMemberCommentReadsUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { clockIn, resolveTimeZone } from '@routine/domain/service/LocalDay';
import { Database } from '@shared/infra/db/Database';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type UserSummary = { name: string; photoUrl?: string };

// Explicit projection: only name and photoUrl of a user ever reach the response.
function toApiMember(
  member: FamilyMemberUseCaseOutput,
  user: undefined | UserSummary,
): FamilyMemberOutput {
  return {
    email: member.email,
    familyId: member.familyId,
    id: member.id,
    inviteExpired: member.inviteExpired,
    joinedAt: member.joinedAt ? member.joinedAt.toISOString() : null,
    role: member.role,
    status: member.status,
    user: user ? { name: user.name, photoUrl: user.photoUrl ?? null } : null,
    userId: member.userId ?? null,
  };
}

@Injectable()
export class FamilyMemberService {
  constructor(
    private readonly acceptFamilyInviteUseCase: AcceptFamilyInviteUseCase,
    private readonly db: Database,
    private readonly addFamilyToCategoryScopesUseCase: AddFamilyToCategoryScopesUseCase,
    private readonly addFamilyToTagScopesUseCase: AddFamilyToTagScopesUseCase,
    private readonly deleteFamilyMemberUseCase: DeleteFamilyMemberUseCase,
    private readonly detachCategoryCreatorFromFamilyUseCase: DetachCategoryCreatorFromFamilyUseCase,
    private readonly detachTagCreatorFromFamilyUseCase: DetachTagCreatorFromFamilyUseCase,
    private readonly removeFamilyAccountFavoritesUseCase: RemoveFamilyAccountFavoritesUseCase,
    private readonly convertMemberTravelersToGuestsUseCase: ConvertMemberTravelersToGuestsUseCase,
    private readonly unlinkUserRowsFromFamilyTripsUseCase: UnlinkUserRowsFromFamilyTripsUseCase,
    private readonly unlinkUserRowsFromFamilyRoutinesUseCase: UnlinkUserRowsFromFamilyRoutinesUseCase,
    private readonly removeRoutineAssigneesByMemberUseCase: RemoveRoutineAssigneesByMemberUseCase,
    private readonly cancelMemberRedemptionsUseCase: CancelMemberRedemptionsUseCase,
    private readonly deleteMemberCommentReadsUseCase: DeleteMemberCommentReadsUseCase,
    private readonly removeFamilyNotificationsUseCase: RemoveFamilyNotificationsUseCase,
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly getFamilyInvitePreviewUseCase: GetFamilyInvitePreviewUseCase,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly inviteFamilyMemberUseCase: InviteFamilyMemberUseCase,
    @Inject('ILogger') private readonly logger: ILogger,
  ) {}

  async accept(userId: string, token: string): Promise<FamilyMemberOutput> {
    // The family module cannot import the user module, so the caller email is resolved here.
    const user = await this.findUserByIdUseCase.execute({ id: userId });

    const member = await this.acceptFamilyInviteUseCase.execute({
      token,
      userEmail: user.email,
      userId,
    });

    // Spec 038 FR 11: the joiner's All categories reach this family. Idempotent, no cross-module transaction.
    await this.addFamilyToCategoryScopesUseCase.execute({ familyId: member.familyId, userId });
    await this.addFamilyToTagScopesUseCase.execute({ familyId: member.familyId, userId });

    return toApiMember(member, { name: user.name, photoUrl: user.photoUrl });
  }

  async delete(userId: string, memberId: string): Promise<void> {
    const removed = await this.deleteFamilyMemberUseCase.execute({ memberId, userId });

    // Spec 038 FR 12: the family keeps its own copy of the leaver's All categories. A pending invite has no user.
    if (removed.userId) {
      await this.detachCategoryCreatorFromFamilyUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      await this.detachTagCreatorFromFamilyUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 094 FR 6: the favorite that pointed to an account of this family goes away.
      await this.removeFamilyAccountFavoritesUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 124 section 4: their family switch and the notice items of this family leave their center.
      await this.removeFamilyNotificationsUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 143 section 4: they stay on the family's trips as guests with their name.
      await this.convertMemberTravelersToGuestsUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 144 section 4 (P10): their personal rows linked to the family's trips leave the trips.
      await this.unlinkUserRowsFromFamilyTripsUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 187 section 4: their personal rows linked to the family's routines leave the routines (the rows stay in Finances).
      await this.unlinkUserRowsFromFamilyRoutinesUseCase.execute({
        familyId: removed.familyId,
        userId: removed.userId,
      });
      // Spec 173 section 4: their assignee rows on the family's tasks go (a task with none means any member).
      // Spec 175 FR 14: their rotations are re-anchored from the day of the acting user (their time zone).
      const { preferences } = await this.getNotificationPreferencesUseCase.execute({ userId });

      // Spec 177 FR 18: the swap requests, dismissals and overrides of the leaver go with them, in ONE transaction.
      const leaverId = removed.userId;

      // Spec 189 section 4: their open reward requests are cancelled (MEMBER_LEFT) in the same transaction.
      // Spec 190 section 4: and so are their read rows of the comments.
      await this.db.runInTransaction(async () => {
        await this.removeRoutineAssigneesByMemberUseCase.execute({
          familyId: removed.familyId,
          today: clockIn(resolveTimeZone(preferences.timeZone), new Date()).today,
          userId: leaverId,
        });
        await this.cancelMemberRedemptionsUseCase.execute({
          familyId: removed.familyId,
          userId: leaverId,
        });
        // Spec 190 section 4: their read rows of the family's comments go (the comments keep their name).
        await this.deleteMemberCommentReadsUseCase.execute({
          familyId: removed.familyId,
          userId: leaverId,
        });
      });
    }
  }

  async findAll(userId: string, familyId: string): Promise<FamilyMemberOutput[]> {
    const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

    const users = await this.findUserSummaries(
      familyId,
      members.flatMap((member) => (member.userId ? [member.userId] : [])),
    );

    return members.map((member) =>
      toApiMember(member, member.userId ? users.get(member.userId) : undefined),
    );
  }

  async invite(
    userId: string,
    familyId: string,
    input: InviteFamilyMemberInput,
  ): Promise<InviteFamilyMemberOutput> {
    const result = await this.inviteFamilyMemberUseCase.execute({
      email: input.email,
      familyId,
      userId,
    });

    return {
      inviteExpiresAt: result.inviteExpiresAt.toISOString(),
      inviteToken: result.inviteToken,
      member: toApiMember(result.member, undefined),
    };
  }

  async preview(userId: string, token: string): Promise<FamilyInvitePreviewOutput> {
    const user = await this.findUserByIdUseCase.execute({ id: userId });

    const preview = await this.getFamilyInvitePreviewUseCase.execute({
      token,
      userEmail: user.email,
    });

    return {
      email: preview.email,
      emailMatches: preview.emailMatches,
      familyId: preview.familyId,
      familyName: preview.familyName,
      inviteExpiresAt: preview.inviteExpiresAt.toISOString(),
    };
  }

  // A failing lookup must never fail the list: members then simply come back with user: null.
  private async findUserSummaries(
    familyId: string,
    ids: string[],
  ): Promise<Map<string, UserSummary>> {
    if (ids.length === 0) {
      return new Map();
    }

    try {
      const users = await this.findUsersByIdsUseCase.execute({ ids });

      return new Map(users.map((user) => [user.id, { name: user.name, photoUrl: user.photoUrl }]));
    } catch {
      this.logger.log(LogLevel.WARN, 'User summaries unavailable for family members', {
        familyId,
        module: 'FamilyMemberService',
      });

      return new Map();
    }
  }
}

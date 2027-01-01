import { ConflictException, Inject, Injectable } from '@nestjs/common';

import { PurgeActivityByOwnerUseCase } from '@activity/application/use-case/PurgeActivityByOwnerUseCase';
import { DeleteApiTokensByOwnerUseCase } from '@api-token/application/use-case/DeleteApiTokensByOwnerUseCase';
import { CreateFamilyInput, FamilyOutput, UpdateFamilyInput } from '@api/family/v1/dto/family.dto';
import {
  FAMILY_OWNED_RECORDS_CHECKS,
  IOwnedRecordsCheck,
} from '@api/family/v1/family-records-checks';
import { todayInSaoPaulo } from '@api/finance/v1/credit-card-today';
import { FamilyUseCaseOutput } from '@family/application/dto/FamilyUseCaseOutput';
import { CreateFamilyUseCase } from '@family/application/use-case/CreateFamilyUseCase';
import { DeleteFamilyUseCase } from '@family/application/use-case/DeleteFamilyUseCase';
import { EnsureFamilyOwnerUseCase } from '@family/application/use-case/EnsureFamilyOwnerUseCase';
import { GetFamilyByIdUseCase } from '@family/application/use-case/GetFamilyByIdUseCase';
import { GetFamilyPendingInvitesUseCase } from '@family/application/use-case/GetFamilyPendingInvitesUseCase';
import { GetUserFamiliesUseCase } from '@family/application/use-case/GetUserFamiliesUseCase';
import { UpdateFamilyUseCase } from '@family/application/use-case/UpdateFamilyUseCase';
import { FamilyStatus } from '@family/domain/enum';
import { AddFamilyToCategoryScopesUseCase } from '@finance/application/use-case/AddFamilyToCategoryScopesUseCase';
import { AddFamilyToTagScopesUseCase } from '@finance/application/use-case/AddFamilyToTagScopesUseCase';
import { DeleteFinanceDataByOwnerUseCase } from '@finance/application/use-case/DeleteFinanceDataByOwnerUseCase';
import { GetFamilyArchiveBlockersUseCase } from '@finance/application/use-case/GetFamilyArchiveBlockersUseCase';
import { RemoveFamilyAccountFavoritesUseCase } from '@finance/application/use-case/RemoveFamilyAccountFavoritesUseCase';
import { RemoveFamilyFromCategoryScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromCategoryScopesUseCase';
import { RemoveFamilyFromTagScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromTagScopesUseCase';
import { RemoveFamilyNotificationsUseCase } from '@notification/application/use-case/RemoveFamilyNotificationsUseCase';
import { DeleteRoutinePointsByFamilyUseCase } from '@routine/application/use-case/DeleteRoutinePointsByFamilyUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTemplatesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutineTemplatesByOwnerUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { DeleteChecklistTemplatesByOwnerUseCase } from '@travel/application/use-case/DeleteChecklistTemplatesByOwnerUseCase';
import { DeletePackingTemplatesByOwnerUseCase } from '@travel/application/use-case/DeletePackingTemplatesByOwnerUseCase';
import { DeletePlaceCategoriesByOwnerUseCase } from '@travel/application/use-case/DeletePlaceCategoriesByOwnerUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { TriggerTripAttachmentSweepUseCase } from '@travel/application/use-case/TriggerTripAttachmentSweepUseCase';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

function toApiOutput(family: FamilyUseCaseOutput): FamilyOutput {
  return {
    createdAt: family.createdAt.toISOString(),
    id: family.id,
    name: family.name,
    ownerId: family.ownerId,
    status: family.status,
    updatedAt: family.updatedAt.toISOString(),
  };
}

@Injectable()
export class FamilyService {
  constructor(
    private readonly addFamilyToCategoryScopesUseCase: AddFamilyToCategoryScopesUseCase,
    private readonly addFamilyToTagScopesUseCase: AddFamilyToTagScopesUseCase,
    private readonly createFamilyUseCase: CreateFamilyUseCase,
    private readonly deleteFamilyUseCase: DeleteFamilyUseCase,
    private readonly deleteApiTokensByOwnerUseCase: DeleteApiTokensByOwnerUseCase,
    private readonly deleteFinanceDataByOwnerUseCase: DeleteFinanceDataByOwnerUseCase,
    private readonly deleteTripsByOwnerUseCase: DeleteTripsByOwnerUseCase,
    private readonly deleteRoutinesByOwnerUseCase: DeleteRoutinesByOwnerUseCase,
    private readonly deleteRoutinePointsByFamilyUseCase: DeleteRoutinePointsByFamilyUseCase,
    private readonly deleteRoutineTemplatesByOwnerUseCase: DeleteRoutineTemplatesByOwnerUseCase,
    private readonly triggerTripAttachmentSweepUseCase: TriggerTripAttachmentSweepUseCase,
    private readonly deletePlaceCategoriesByOwnerUseCase: DeletePlaceCategoriesByOwnerUseCase,
    private readonly deleteChecklistTemplatesByOwnerUseCase: DeleteChecklistTemplatesByOwnerUseCase,
    private readonly deletePackingTemplatesByOwnerUseCase: DeletePackingTemplatesByOwnerUseCase,
    private readonly ensureFamilyOwnerUseCase: EnsureFamilyOwnerUseCase,
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
    private readonly getFamilyArchiveBlockersUseCase: GetFamilyArchiveBlockersUseCase,
    private readonly getFamilyByIdUseCase: GetFamilyByIdUseCase,
    private readonly getFamilyPendingInvitesUseCase: GetFamilyPendingInvitesUseCase,
    private readonly getUserFamiliesUseCase: GetUserFamiliesUseCase,
    private readonly purgeActivityByOwnerUseCase: PurgeActivityByOwnerUseCase,
    private readonly removeFamilyAccountFavoritesUseCase: RemoveFamilyAccountFavoritesUseCase,
    private readonly removeFamilyFromCategoryScopesUseCase: RemoveFamilyFromCategoryScopesUseCase,
    private readonly removeFamilyFromTagScopesUseCase: RemoveFamilyFromTagScopesUseCase,
    private readonly removeFamilyNotificationsUseCase: RemoveFamilyNotificationsUseCase,
    private readonly updateFamilyUseCase: UpdateFamilyUseCase,
    @Inject(FAMILY_OWNED_RECORDS_CHECKS)
    private readonly ownedRecordsChecks: IOwnedRecordsCheck[],
  ) {}

  private async assertNoPendingItems(userId: string, familyId: string): Promise<void> {
    // 404 (non-member) -> 403 (non-owner) before anything about the family is revealed.
    const family = await this.ensureFamilyOwnerUseCase.execute({ familyId, userId });

    if (family.status === FamilyStatus.ARCHIVED) {
      return;
    }

    const [finance, pendingInvites] = await Promise.all([
      this.getFamilyArchiveBlockersUseCase.execute({ familyId, today: todayInSaoPaulo() }),
      this.getFamilyPendingInvitesUseCase.execute({ familyId }),
    ]);
    const { counts, ...lists } = finance;

    if (Object.values(counts).every((count) => count === 0) && pendingInvites.length === 0) {
      return;
    }

    throw new ConflictException({
      blockers: { ...lists, pendingInvites },
      counts: { ...counts, pendingInvites: pendingInvites.length },
      message: 'Family has pending items',
    });
  }

  async create(userId: string, input: CreateFamilyInput): Promise<FamilyOutput> {
    // The family module cannot import the user module, so the owner email is resolved here.
    const user = await this.findUserByIdUseCase.execute({ id: userId });

    const family = await this.createFamilyUseCase.execute({
      name: input.name,
      ownerEmail: user.email,
      ownerId: userId,
    });

    // Spec 038 FR 11: the creator's All categories reach the new family. Idempotent, no cross-module transaction.
    await this.addFamilyToCategoryScopesUseCase.execute({ familyId: family.id, userId });
    // Spec 043 §4: same for their All tags.
    await this.addFamilyToTagScopesUseCase.execute({ familyId: family.id, userId });

    return toApiOutput(family);
  }

  async delete(userId: string, familyId: string): Promise<void> {
    // 404 (non-member) -> 403 (non-owner) -> 409 (still owns records) -> delete.
    await this.ensureFamilyOwnerUseCase.execute({ familyId, userId });

    const results = await Promise.all(
      this.ownedRecordsChecks.map(async (check) =>
        check.execute({ owner: OwnerType.FAMILY, ownerId: familyId }),
      ),
    );

    if (results.some(Boolean)) {
      throw new ConflictException('Family still owns records');
    }

    await this.deleteFamilyUseCase.execute({ familyId, userId });
    // Spec 165 section 4: the family's inbox items and reinvestment settings go with it (they never block the delete).
    await this.deleteFinanceDataByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 165 section 4: tokens targeting the deleted family go with it.
    await this.deleteApiTokensByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 038 FR 13: the family leaves the scopes of every All category.
    await this.removeFamilyFromCategoryScopesUseCase.execute({ familyId });
    await this.removeFamilyFromTagScopesUseCase.execute({ familyId });
    // Spec 094 FR 6: nobody keeps a favorite pointing to an account of the deleted family.
    await this.removeFamilyAccountFavoritesUseCase.execute({ familyId });
    // Spec 124 section 4: nobody keeps notice items of the deleted family.
    await this.removeFamilyNotificationsUseCase.execute({ familyId });
    // Spec 127 FR 15: the history of the deleted family goes with it.
    await this.purgeActivityByOwnerUseCase.execute({ owner: OwnerType.FAMILY, ownerId: familyId });
    // Spec 143 section 4: the trips of the deleted family go with it (they never block the delete).
    await this.deleteTripsByOwnerUseCase.execute({ owner: OwnerType.FAMILY, ownerId: familyId });
    // Spec 189 section 4: its rewards, redemptions and points settings go before the routines.
    await this.deleteRoutinePointsByFamilyUseCase.execute({ familyId });
    // Spec 173 section 4: its routines (tasks and assignees cascade) go with it and never block the delete.
    await this.deleteRoutinesByOwnerUseCase.execute({ owner: OwnerType.FAMILY, ownerId: familyId });
    // Spec 184: its routine templates (tasks cascade) go with it.
    await this.deleteRoutineTemplatesByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 149 section 4: its place categories go after the trips (and their places).
    await this.deletePlaceCategoriesByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 155 section 4: its checklist templates go with it.
    await this.deleteChecklistTemplatesByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 156 section 4: its packing templates go with it.
    await this.deletePackingTemplatesByOwnerUseCase.execute({
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });
    // Spec 152 FR 18: the files of its trips are removed by one sweep run in the background.
    await this.triggerTripAttachmentSweepUseCase.execute();
  }

  async findAll(userId: string): Promise<FamilyOutput[]> {
    const families = await this.getUserFamiliesUseCase.execute({ userId });

    return families.map((family) => toApiOutput(family));
  }

  async findById(userId: string, familyId: string): Promise<FamilyOutput> {
    const family = await this.getFamilyByIdUseCase.execute({ familyId, userId });

    return toApiOutput(family);
  }

  async update(userId: string, familyId: string, input: UpdateFamilyInput): Promise<FamilyOutput> {
    // Spec 042: archiving an ACTIVE family is refused while it has pending items (409 + blockers).
    if (input.status === FamilyStatus.ARCHIVED) {
      await this.assertNoPendingItems(userId, familyId);
    }

    const family = await this.updateFamilyUseCase.execute({
      familyId,
      name: input.name,
      status: input.status,
      userId,
    });

    return toApiOutput(family);
  }
}

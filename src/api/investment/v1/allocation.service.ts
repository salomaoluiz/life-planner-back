import { Injectable } from '@nestjs/common';

import {
  AllocationOutputType,
  ContributionOutputType,
  SettingsOutputType,
} from '@api/investment/v1/dto/allocation.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import {
  GetAllocationInput,
  SetAllocationTargetsInput,
  SetContributionSettingsInput,
  SimulateContributionInput,
} from '@investment/application/dto/Allocation';
import { GetAllocationUseCase } from '@investment/application/use-case/GetAllocationUseCase';
import { SetAllocationTargetsUseCase } from '@investment/application/use-case/SetAllocationTargetsUseCase';
import { SetContributionSettingsUseCase } from '@investment/application/use-case/SetContributionSettingsUseCase';
import { SimulateContributionUseCase } from '@investment/application/use-case/SimulateContributionUseCase';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

type Without<T> = Omit<T, 'accessibleOwners'>;

// Spec 139: the API only validates and aggregates; the rules live in the use cases.
@Injectable()
export class AllocationService {
  constructor(
    private readonly getAllocationUseCase: GetAllocationUseCase,
    private readonly setAllocationTargetsUseCase: SetAllocationTargetsUseCase,
    private readonly setContributionSettingsUseCase: SetContributionSettingsUseCase,
    private readonly simulateContributionUseCase: SimulateContributionUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async get(userId: string, input: Without<GetAllocationInput>): Promise<AllocationOutputType> {
    const result = await this.getAllocationUseCase.execute({
      ...input,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return {
      ...result,
      quotes: { ...result.quotes, asOf: result.quotes.asOf?.toISOString() ?? null },
    };
  }

  async setSettings(
    userId: string,
    input: Without<SetContributionSettingsInput>,
  ): Promise<SettingsOutputType> {
    return this.setContributionSettingsUseCase.execute({
      ...input,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });
  }

  async setTargets(
    userId: string,
    input: Without<SetAllocationTargetsInput>,
  ): Promise<AllocationOutputType> {
    await this.setAllocationTargetsUseCase.execute({
      ...input,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return this.get(userId, { ownerId: input.ownerId });
  }

  async simulate(
    userId: string,
    input: Without<SimulateContributionInput>,
  ): Promise<ContributionOutputType> {
    const result = await this.simulateContributionUseCase.execute({
      ...input,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return {
      ...result,
      quotes: { ...result.quotes, asOf: result.quotes.asOf?.toISOString() ?? null },
    };
  }

  // Resolved on every request: the caller plus every family they own or joined.
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }
}

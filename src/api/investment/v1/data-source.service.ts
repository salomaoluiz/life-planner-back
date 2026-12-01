import { Injectable } from '@nestjs/common';

import {
  DataSourcesOutputType,
  DataSourceTestOutputType,
} from '@api/investment/v1/dto/data-source.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetDataSourcesUseCase } from '@investment/application/use-case/GetDataSourcesUseCase';
import { TestDataSourceUseCase } from '@investment/application/use-case/TestDataSourceUseCase';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { MarketDataProvider } from '@investment/domain/enum/MarketData';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 132 FR 18-19: where the market data comes from; global data, read by every investor.
@Injectable()
export class DataSourceService {
  constructor(
    private readonly getDataSourcesUseCase: GetDataSourcesUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly testDataSourceUseCase: TestDataSourceUseCase,
  ) {}

  async get(userId: string): Promise<DataSourcesOutputType> {
    const view = await this.getDataSourcesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return {
      kinds: view.kinds.map((kind) => ({
        ...kind,
        lastAnsweredAt: kind.lastAnsweredAt?.toISOString() ?? null,
      })),
      month: view.month,
      providers: view.providers.map((provider) => ({
        ...provider,
        lastErrorAt: provider.lastErrorAt?.toISOString() ?? null,
        lastSuccessAt: provider.lastSuccessAt?.toISOString() ?? null,
      })),
      resetsOn: view.resetsOn,
    };
  }

  async test(userId: string, provider: MarketDataProvider): Promise<DataSourceTestOutputType> {
    return this.testDataSourceUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      provider,
      userId,
    });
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

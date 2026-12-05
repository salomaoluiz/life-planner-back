import { Inject } from '@nestjs/common';

import { IFinanceTripRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface GetPopularTripCategoriesInput {
  excludeTripId: string;
  limit: number;
  owner: OwnerType;
  ownerId: string;
}

// Spec 146 FR 13 (b): the categories most used by the rows of the owner's other trips (not cancelled).
export class GetPopularTripCategoriesUseCase implements UseCaseWithParams<
  GetPopularTripCategoriesInput,
  string[]
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: GetPopularTripCategoriesInput): Promise<string[]> {
    return this.tripRepository.findPopularCategoryIds(params);
  }
}

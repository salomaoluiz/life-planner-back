import { Inject } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IInboxVersionRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 165: the inbox data version of each owner, in order. The caller has already authorized the owners.
export class GetInboxVersionsUseCase implements UseCaseWithParams<OwnerAccess[], number[]> {
  constructor(
    @Inject('IInboxVersionRepository')
    private readonly inboxVersionRepository: IInboxVersionRepository,
  ) {}

  async execute(owners: OwnerAccess[]): Promise<number[]> {
    return this.inboxVersionRepository.findVersions(owners);
  }
}

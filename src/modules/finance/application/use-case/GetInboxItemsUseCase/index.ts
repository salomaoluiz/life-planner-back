import { Inject } from '@nestjs/common';

import { GetInboxItemsInput, GetInboxItemsSchema } from '@finance/application/dto/Inbox';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 3: the OPEN items of the readable owners, ordered by date then creation by the repository.
export class GetInboxItemsUseCase implements UseCaseWithParams<
  GetInboxItemsInput,
  FinanceInboxItemEntity[]
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: GetInboxItemsInput): Promise<FinanceInboxItemEntity[]> {
    const input = validate(GetInboxItemsSchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return [];
    }

    return this.inboxRepository.findOpenInboxItems(owners);
  }
}

import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { DismissGroupInput, DismissGroupSchema } from '@stock/application/dto/Brand';
import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import { IStockBrandRepository } from '@stock/domain/repository';

// Spec 133 FR 32: "Não agrupar" stores the group (by the key the suggestion carried, the hash of its item ids) so it is not suggested again.
export class DismissGroupSuggestionUseCase implements UseCaseWithParams<DismissGroupInput, void> {
  constructor(
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
  ) {}

  async execute(params: DismissGroupInput): Promise<void> {
    const input = validate(DismissGroupSchema, params);
    const access = input.accessibleOwners.find((owner) => owner.ownerId === input.ownerId);

    if (!access) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, access);
    await this.brandRepository.dismissGroup(access, input.key);
  }
}

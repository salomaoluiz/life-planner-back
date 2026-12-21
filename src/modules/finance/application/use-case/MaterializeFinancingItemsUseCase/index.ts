import { Inject } from '@nestjs/common';

import {
  MaterializeFinancingItemsInput,
  MaterializeFinancingItemsSchema,
} from '@finance/application/dto/Financing';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 14: creates the missing item of the current month of every active financing (the monthly job: no
// owners) or of the readable owners (the safety net of finance reads, remembered per owner for the gate TTL of 081).
// Idempotent: the unique index and the "item exists" check make a second run create nothing. Returns the items created.
export class MaterializeFinancingItemsUseCase implements UseCaseWithParams<
  MaterializeFinancingItemsInput,
  number
> {
  private readonly done = new Map<string, number>();

  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: MaterializeFinancingItemsInput): Promise<number> {
    const input = validate(MaterializeFinancingItemsSchema, params);
    const month = input.today.slice(0, 7);
    const ttl = this.env.financeMaterializationGateTtlMs;
    const key = input.owners
      ? `${month}|${narrowOwners(input.owners)
          .map((owner) => owner.ownerId)
          .sort()
          .join(',')}`
      : undefined;

    if (key && ttl > 0 && (this.done.get(key) ?? 0) > Date.now()) {
      return 0;
    }

    const financings = input.owners
      ? await this.financingRepository.findFinancingsByOwners(narrowOwners(input.owners))
      : await this.financingRepository.findActiveFinancings();
    const states = await this.stateService.load(
      financings.filter((financing) => financing.archivedAt === null),
      input.today,
    );
    let created = 0;

    for (const state of states) {
      if (!state.item && (await this.stateService.syncState(state, input.today))) {
        created += 1;
      }
    }
    if (key && ttl > 0) {
      this.done.set(key, Date.now() + ttl);
    }

    return created;
  }
}

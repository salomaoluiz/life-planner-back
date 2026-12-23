import { Inject, NotFoundException } from '@nestjs/common';

import {
  DeleteFinancingEventInput,
  DeleteFinancingEventSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { financingError } from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 23, 171 FR 12: undo of a balance adjustment, a term change or a payment change; an extra payment goes with its row.
export class DeleteFinancingEventUseCase implements UseCaseWithParams<
  DeleteFinancingEventInput,
  FinancingState
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: DeleteFinancingEventInput): Promise<FinancingState> {
    const input = validate(DeleteFinancingEventSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      true,
    );
    const event = await this.financingRepository.findFinancingEventById(input.eventId);

    if (!event || event.financingId !== financing.id) {
      throw new NotFoundException('Event not found');
    }
    if (event.kind === 'EXTRA_PAYMENT') {
      throw financingError(
        'USE_TRANSACTION_DELETE',
        'Delete the payment row to remove an extra payment',
      );
    }

    await this.financingRepository.deleteFinancingEvent(event.id);

    return this.stateService.sync(financing, input.today, input.locale);
  }
}

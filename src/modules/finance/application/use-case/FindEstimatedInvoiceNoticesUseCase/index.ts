import { Inject } from '@nestjs/common';

import { EstimatedInvoiceNotice } from '@finance/domain/entity/TripClosing';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 163 FR 24: the groups the invoice push is about, one grouped read for the users of the run.
export class FindEstimatedInvoiceNoticesUseCase implements UseCaseWithParams<
  { userIds: string[] },
  EstimatedInvoiceNotice[]
> {
  constructor(
    @Inject('IFinanceTripClosingRepository')
    private readonly closingRepository: IFinanceTripClosingRepository,
  ) {}

  async execute(params: { userIds: string[] }): Promise<EstimatedInvoiceNotice[]> {
    return this.closingRepository.findEstimatedInvoiceNotices(params.userIds);
  }
}

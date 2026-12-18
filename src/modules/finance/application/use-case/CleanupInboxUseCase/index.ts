import { Inject } from '@nestjs/common';

import { CleanupInboxInput, CleanupInboxSchema } from '@finance/application/dto/Inbox';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const DAY_MS = 86_400_000;
// Spec 165 FR 3: RECORDED/DISCARDED items are deleted 30 days after the change.
export const INBOX_RETENTION_DAYS = 30;

export class CleanupInboxUseCase implements UseCaseWithParams<CleanupInboxInput, number> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: CleanupInboxInput = {}): Promise<number> {
    const input = validate(CleanupInboxSchema, params);
    const now = (input.now ?? new Date()).getTime();

    return this.inboxRepository.deleteClosedInboxItems(
      new Date(now - INBOX_RETENTION_DAYS * DAY_MS),
    );
  }
}

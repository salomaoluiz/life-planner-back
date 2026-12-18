import { Inject } from '@nestjs/common';

import {
  SyncReinvestmentInput,
  SyncReinvestmentSchema,
} from '@finance/application/dto/Reinvestment';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import {
  firstDayOfMonth,
  lastDayOfMonth,
  reinvestmentAmount,
  reinvestmentDescription,
} from '@finance/domain/service/ReinvestmentMath';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 12-17, 9: keeps the one OPEN REINVESTMENT item of an owner and month in step with the received incomes.
// Runs inside the caller's transaction (Database ambient client); the settings row is locked FOR UPDATE and read with
// the month's items in ONE statement, so concurrent income writes serialize before deciding the open item. Automatic
// write: records no activity. Never touches RECORDED items (FR 16).
export class SyncReinvestmentUseCase implements UseCaseWithParams<
  SyncReinvestmentInput,
  FinanceInboxItemEntity | null
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: SyncReinvestmentInput): Promise<FinanceInboxItemEntity | null> {
    const input = validate(SyncReinvestmentSchema, params);
    const state = await this.inboxRepository.findReinvestmentForSync({
      month: firstDayOfMonth(input.month),
      owner: input.owner,
      ownerId: input.ownerId,
    });

    if (!state.settings?.enabled) {
      return null;
    }

    const { items, settings } = state;
    const open = items.find((item) => item.status === FinanceInboxStatus.OPEN);
    const recorded = items
      .filter((item) => item.status === FinanceInboxStatus.RECORDED)
      .reduce((sum, item) => sum + item.amount, 0);
    const desired = reinvestmentAmount(input.totalCents, recorded);

    if (desired <= 0) {
      if (open) {
        await this.inboxRepository.deleteInboxItem(open.id);
      }

      return null;
    }

    const description = reinvestmentDescription(input.month, input.locale, recorded > 0);

    if (open) {
      return this.inboxRepository.updateInboxItem(open.id, {
        accountId: settings.accountId,
        amount: desired,
        categoryId: settings.categoryId,
        description,
        missingFxCount: input.missingFxCount,
      });
    }

    const discarded = items
      .filter((item) => item.status === FinanceInboxStatus.DISCARDED)
      .reduce((max, item) => Math.max(max, item.discardedAmount ?? item.amount), -Infinity);

    // FR 9/15: a discarded item blocks a new open item until the amount exceeds what it had when discarded.
    if (desired <= discarded) {
      return null;
    }

    return this.inboxRepository.createInboxItem({
      accountId: settings.accountId,
      amount: desired,
      categoryId: settings.categoryId,
      currency: 'BRL',
      date: lastDayOfMonth(input.month),
      description,
      kind: FinanceInboxKind.EXPENSE,
      missingFxCount: input.missingFxCount,
      month: firstDayOfMonth(input.month),
      owner: input.owner,
      ownerId: input.ownerId,
      source: FinanceInboxSource.REINVESTMENT,
    });
  }
}

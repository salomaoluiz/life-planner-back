import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { checkSettlementLink } from '@finance/domain/service/SettlementLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface LinkSettlementRowInput {
  accessibleOwners: OwnerAccess[];
  currency: string;
  direction: SettlementDirection;
  transactionId: string;
  tripId: string;
}
export interface LinkSettlementRowResult {
  accountId: string;
  accountName: null | string;
  date: string;
  previousCategoryId: string;
  transactionId: string;
  value: number;
}

// Spec 160 FR 9: validates every rule, then moves the row to the settlement category with the trip and the lock.
export class LinkSettlementRowUseCase implements UseCaseWithParams<
  LinkSettlementRowInput,
  LinkSettlementRowResult
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: LinkSettlementRowInput): Promise<LinkSettlementRowResult> {
    const facts = await this.repository.findLinkFacts(params.transactionId);

    if (!facts || !hasOwnerAccess(params.accessibleOwners, facts)) {
      throw new NotFoundException('Transaction not found');
    }

    const access = params.accessibleOwners.find(
      (owner) => owner.owner === facts.owner && owner.ownerId === facts.ownerId,
    );
    const reason = checkSettlementLink({
      currency: params.currency,
      direction: params.direction,
      facts,
      tripId: params.tripId,
      writable: !access?.archived,
    });

    if (reason) {
      throw new UnprocessableEntityException({
        code: 'SETTLEMENT_LINK_INVALID',
        message: 'This transaction cannot be linked to a settlement',
        reason,
      });
    }

    const { previousCategoryId } = await this.repository.linkRow({
      direction: params.direction,
      id: params.transactionId,
      tripId: params.tripId,
    });
    const row = await this.repository.findRow(params.transactionId);

    return {
      accountId: facts.accountId as string,
      accountName: row?.accountName ?? null,
      date: facts.date,
      previousCategoryId,
      transactionId: params.transactionId,
      value: facts.value,
    };
  }
}

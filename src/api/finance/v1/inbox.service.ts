import { Injectable } from '@nestjs/common';

import { InboxItemApi } from '@api/finance/v1/dto/inbox.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { DiscardInboxItemUseCase } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { GetInboxCountUseCase } from '@finance/application/use-case/GetInboxCountUseCase';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import { RestoreInboxItemUseCase } from '@finance/application/use-case/RestoreInboxItemUseCase';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';

export function toInboxItemOutput(item: FinanceInboxItemEntity): InboxItemApi {
  return {
    accountId: item.accountId,
    amount: item.amount,
    categoryId: item.categoryId,
    createdAt: item.createdAt.toISOString(),
    creditCardId: item.creditCardId,
    currency: item.currency,
    date: item.date,
    description: item.description,
    id: item.id,
    kind: item.kind,
    missingFxCount: item.missingFxCount,
    month: item.month,
    owner: item.owner,
    ownerId: item.ownerId,
    source: item.source,
    sourceText: item.sourceText,
    tokenName: item.tokenName,
  };
}

@Injectable()
export class InboxService {
  constructor(
    private readonly discardInboxItemUseCase: DiscardInboxItemUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getInboxCountUseCase: GetInboxCountUseCase,
    private readonly getInboxItemsUseCase: GetInboxItemsUseCase,
    private readonly restoreInboxItemUseCase: RestoreInboxItemUseCase,
  ) {}

  async count(userId: string, ownerIds?: string[]): Promise<{ count: number }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return {
      count: await this.getInboxCountUseCase.execute({ accessibleOwners, ownerIds }),
    };
  }

  async discard(userId: string, id: string): Promise<InboxItemApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const item = await this.discardInboxItemUseCase.execute({
      accessibleOwners,
      id,
      userId,
    });

    return toInboxItemOutput(item);
  }

  async findAll(
    userId: string,
    ownerIds?: string[],
  ): Promise<{ count: number; items: InboxItemApi[] }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const items = await this.getInboxItemsUseCase.execute({ accessibleOwners, ownerIds });

    return { count: items.length, items: items.map(toInboxItemOutput) };
  }

  async restore(userId: string, id: string): Promise<InboxItemApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const item = await this.restoreInboxItemUseCase.execute({ accessibleOwners, id });

    return toInboxItemOutput(item);
  }
}

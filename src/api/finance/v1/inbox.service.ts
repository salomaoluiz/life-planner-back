import { Injectable } from '@nestjs/common';

import { InboxItemApi } from '@api/finance/v1/dto/inbox.dto';
import { resolveExternalInboxDate } from '@api/finance/v1/external-inbox-date';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { resolveFinancingContext } from '@api/finance/v1/financing.service';
import { CreateExternalInboxItemUseCase } from '@finance/application/use-case/CreateExternalInboxItemUseCase';
import { DiscardInboxItemUseCase } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { GetFinancingItemPanelsUseCase } from '@finance/application/use-case/GetFinancingItemPanelsUseCase';
import { GetInboxCountUseCase } from '@finance/application/use-case/GetInboxCountUseCase';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import { MaterializeFinancingItemsUseCase } from '@finance/application/use-case/MaterializeFinancingItemsUseCase';
import { RestoreInboxItemUseCase } from '@finance/application/use-case/RestoreInboxItemUseCase';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { localMoment } from '@notification/domain/service/NotificationClock';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApiTokenAuthContext } from '@shared/infra/http/guards/types';

export interface ExternalInboxCreateResult {
  duplicate: boolean;
  id: string;
  message: string;
}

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
    ...(item.financingId ? { financingId: item.financingId } : {}),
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

function toOwnerType(owner: 'FAMILY' | 'USER'): OwnerType {
  return owner === 'USER' ? OwnerType.USER : OwnerType.FAMILY;
}

@Injectable()
export class InboxService {
  constructor(
    private readonly createExternalInboxItemUseCase: CreateExternalInboxItemUseCase,
    private readonly discardInboxItemUseCase: DiscardInboxItemUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getFinancingItemPanelsUseCase: GetFinancingItemPanelsUseCase,
    private readonly getInboxCountUseCase: GetInboxCountUseCase,
    private readonly getInboxItemsUseCase: GetInboxItemsUseCase,
    private readonly materializeFinancingItemsUseCase: MaterializeFinancingItemsUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly restoreInboxItemUseCase: RestoreInboxItemUseCase,
  ) {}

  async count(userId: string, ownerIds?: string[]): Promise<{ count: number }> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    return {
      count: await this.getInboxCountUseCase.execute({ accessibleOwners, ownerIds }),
    };
  }

  // Spec 165 FR 24-29: token user time zone and language come from notification preferences (defaults: São Paulo,
  // pt-BR); the external create use case validates the body, rate-limits, dedups and matches the source.
  async createExternal(
    apiToken: ApiTokenAuthContext,
    body: unknown,
  ): Promise<ExternalInboxCreateResult> {
    const { preferences } = await this.getNotificationPreferencesUseCase.execute({
      userId: apiToken.userId,
    });
    const now = new Date();
    const raw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    const accessibleOwners = await this.financeAccessService.resolve(apiToken.userId);

    return this.createExternalInboxItemUseCase.execute({
      accessibleOwners,
      amount: raw.amount,
      date: resolveExternalInboxDate(raw.date, preferences.timeZone, now),
      defaultAccountId: apiToken.defaultAccountId,
      defaultCreditCardId: apiToken.defaultCreditCardId,
      description: raw.description,
      kind: raw.kind,
      locale: preferences.locale,
      now,
      owner: toOwnerType(apiToken.owner),
      ownerId: apiToken.ownerId,
      source: raw.source,
      today: localMoment(now, preferences.timeZone).date,
      tokenId: apiToken.id,
      userId: apiToken.userId,
    });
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
    const today = resolveFinancingContext({}).today;

    // Spec 167 FR 14: the safety net of the monthly job, gated per owner for the 081 TTL.
    await this.materializeFinancingItemsUseCase.execute({ owners: accessibleOwners, today });

    const items = await this.getInboxItemsUseCase.execute({ accessibleOwners, ownerIds });
    const financingIds = items
      .map((item) => item.financingId)
      .filter((id): id is string => id !== null);
    const panels =
      financingIds.length === 0
        ? []
        : await this.getFinancingItemPanelsUseCase.execute({
            accessibleOwners,
            financingIds,
            today,
          });

    return {
      count: items.length,
      items: items.map((item) => ({
        ...toInboxItemOutput(item),
        ...(panels.some((panel) => panel.id === item.financingId)
          ? { financing: panels.find((panel) => panel.id === item.financingId) }
          : {}),
      })),
    };
  }

  async restore(userId: string, id: string): Promise<InboxItemApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const item = await this.restoreInboxItemUseCase.execute({ accessibleOwners, id });

    return toInboxItemOutput(item);
  }
}

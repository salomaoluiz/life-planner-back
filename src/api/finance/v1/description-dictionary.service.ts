import { Injectable } from '@nestjs/common';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { resolveToday } from '@api/finance/v1/finance-query';
import { GetDescriptionDictionaryUseCase } from '@finance/application/use-case/GetDescriptionDictionaryUseCase';

@Injectable()
export class DescriptionDictionaryService {
  constructor(
    private readonly financeAccessService: FinanceAccessService,
    private readonly getDescriptionDictionaryUseCase: GetDescriptionDictionaryUseCase,
  ) {}

  async get(userId: string, today?: string) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const { accounts, cards, categories, entries, tags } =
      await this.getDescriptionDictionaryUseCase.execute({
        accessibleOwners,
        today: resolveToday(today),
      });

    return {
      entries: entries.map((entry) => ({
        a: entry.accountId,
        c: entry.creditCardId,
        cur: entry.currency,
        d: entry.description,
        f: entry.fixedAmount,
        g: entry.tagIds.length > 0 ? entry.tagIds : undefined,
        k: entry.categoryId,
        n: entry.count,
        o: entry.ownerId,
        s: entry.score,
        t: entry.type,
        u: entry.lastUsedAt,
      })),
      lookups: {
        accounts: Object.fromEntries(
          accounts.map((account) => [
            account.id,
            {
              currency: account.currency,
              name: account.name,
              ownerId: account.ownerId,
              status: account.status,
            },
          ]),
        ),
        cards: Object.fromEntries(
          cards.map((card) => [
            card.id,
            {
              currency: card.currency,
              name: card.title,
              ownerId: card.ownerId,
              status: card.status,
            },
          ]),
        ),
        categories: Object.fromEntries(
          categories.map((category) => [
            category.id,
            {
              color: category.iconColor,
              icon: category.icon,
              name: category.name,
              scope: [...new Set(category.scopes.map((scope) => scope.ownerId))],
              status: category.status,
              type: category.type,
            },
          ]),
        ),
        tags: Object.fromEntries(tags.map((tag) => [tag.id, { name: tag.name }])),
      },
      version: 1 as const,
    };
  }
}

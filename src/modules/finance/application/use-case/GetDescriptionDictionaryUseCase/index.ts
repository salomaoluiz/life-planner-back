import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { AccessibleOwnersSchema } from '@finance/application/dto/FinanceCommon';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { DescriptionDictionaryEntry } from '@finance/domain/entity/DescriptionDictionaryEntry';
import TagEntity from '@finance/domain/entity/TagEntity';
import {
  IFinanceAccountRepository,
  IFinanceCategoryRepository,
  IFinanceCreditCardRepository,
  IFinanceTagRepository,
  IFinanceTransactionRepository,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 129 FR 2 / 5: the last 12 months, up to 1,000 descriptions.
const WINDOW_MONTHS = 12;
const MAX_ENTRIES = 1000;

const GetDescriptionDictionarySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type GetDescriptionDictionaryInput = z.input<typeof GetDescriptionDictionarySchema>;

// The entries plus each referenced entity once (what the row and `applySuggestion` need).
export interface DescriptionDictionary {
  accounts: AccountEntity[];
  cards: CreditCardEntity[];
  categories: CategoryEntity[];
  entries: DescriptionDictionaryEntry[];
  tags: TagEntity[];
}

export class GetDescriptionDictionaryUseCase implements UseCaseWithParams<
  GetDescriptionDictionaryInput,
  DescriptionDictionary
> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject('IFinanceCategoryRepository')
    private readonly categoryRepository: IFinanceCategoryRepository,
    @Inject('IFinanceCreditCardRepository')
    private readonly creditCardRepository: IFinanceCreditCardRepository,
    @Inject('IFinanceTagRepository')
    private readonly tagRepository: IFinanceTagRepository,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: GetDescriptionDictionaryInput): Promise<DescriptionDictionary> {
    const input = validate(GetDescriptionDictionarySchema, params);
    // Archived families are left out (FR 14 of the device filter is only for stale copies).
    const owners = input.accessibleOwners.filter((access) => !access.archived);
    const entries = await this.transactionRepository.findDescriptionDictionary({
      from: windowStart(input.today),
      limit: MAX_ENTRIES,
      owners,
      to: endOfMonth(input.today),
      today: input.today,
    });

    if (entries.length === 0) {
      return { accounts: [], cards: [], categories: [], entries, tags: [] };
    }

    const accountIds = unique(entries.map((entry) => entry.accountId));
    const cardIds = unique(entries.map((entry) => entry.creditCardId));
    const categoryIds = new Set(entries.map((entry) => entry.categoryId));
    const tagIds = new Set(entries.flatMap((entry) => entry.tagIds));
    const [accounts, cards, categories, tags] = await Promise.all([
      this.accountRepository.findAccountsByIds(accountIds),
      this.creditCardRepository.findCreditCardsByIds(cardIds),
      this.categoryRepository.findCategories({ owners }),
      tagIds.size > 0 ? this.tagRepository.findTags({ owners }) : Promise.resolve([]),
    ]);

    return {
      accounts,
      cards,
      categories: categories.filter((category) => categoryIds.has(category.id)),
      entries,
      tags: tags.filter((tag) => tagIds.has(tag.id)),
    };
  }
}

// The first day of the month 11 months back: 12 calendar months including the current one.
function endOfMonth(today: string): string {
  const [year, month] = today.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return `${today.slice(0, 7)}-${String(last).padStart(2, '0')}`;
}
function unique(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => value !== undefined))];
}
function windowStart(today: string): string {
  const [year, month] = today.split('-').map(Number);
  const index = year * 12 + (month - 1) - (WINDOW_MONTHS - 1);

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
}

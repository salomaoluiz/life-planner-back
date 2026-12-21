import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  UnprocessableEntityException,
} from '@nestjs/common';

import {
  CreateExternalInboxItemInput,
  CreateExternalInboxItemResult,
  CreateExternalInboxItemSchema,
} from '@finance/application/dto/Inbox';
import { InboxRateLimit } from '@finance/application/service/InboxRateLimit';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { AccountStatus, FinanceInboxKind, FinanceInboxSource } from '@finance/domain/enum';
import {
  IFinanceAccountRepository,
  IFinanceCreditCardRepository,
  IFinanceInboxRepository,
} from '@finance/domain/repository';
import { parseLooseAmount } from '@finance/domain/service/InboxAmount';
import {
  INBOX_DEDUP_WINDOW_MS,
  INBOX_EXTERNAL_DESCRIPTION_MAX,
  INBOX_EXTERNAL_SOURCE_MAX,
  INBOX_OPEN_ITEM_LIMIT,
  inboxDedupKey,
  InboxExternalErrorCode,
  inboxExternalErrorMessage,
  isInboxDateAllowed,
} from '@finance/domain/service/InboxExternal';
import { formatInboxMessage, InboxMessageLocale } from '@finance/domain/service/InboxMessage';
import { matchSource } from '@finance/domain/service/InboxSourceMatch';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

function invalid(locale: InboxMessageLocale, code: InboxExternalErrorCode): never {
  throw unprocessable(code, inboxExternalErrorMessage(locale, code));
}
function normalizeDescription(value: unknown): null | string {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length >= 1 && trimmed.length <= INBOX_EXTERNAL_DESCRIPTION_MAX ? trimmed : null;
}
function normalizeKind(value: unknown): FinanceInboxKind | null | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  return value === FinanceInboxKind.EXPENSE || value === FinanceInboxKind.INCOME ? value : null;
}
function normalizeSource(value: unknown): null | string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return undefined;
  }

  return trimmed.length <= INBOX_EXTERNAL_SOURCE_MAX ? trimmed : null;
}
function unprocessable(
  code: InboxExternalErrorCode,
  message: string,
): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}

// Spec 165 FR 24-30: a scoped token creates an API item for its owner. Validation errors answer 422 `{ code, message }`
// with a one-line message in the user's language; the rate limit runs after validation and owner access; dedup looks
// for the same token/description/amount/date/kind within 2 minutes before the item limit.
export class CreateExternalInboxItemUseCase implements UseCaseWithParams<
  CreateExternalInboxItemInput,
  CreateExternalInboxItemResult
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
    @Inject('IFinanceCreditCardRepository')
    private readonly creditCardRepository: IFinanceCreditCardRepository,
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject(InboxRateLimit)
    private readonly rateLimit: InboxRateLimit,
  ) {}

  private defaultDestination(
    input: { defaultAccountId?: null | string; defaultCreditCardId?: null | string },
    kind: FinanceInboxKind,
  ): { accountId?: string; creditCardId?: string } {
    if (input.defaultCreditCardId && kind === FinanceInboxKind.EXPENSE) {
      return { creditCardId: input.defaultCreditCardId };
    }

    return input.defaultAccountId ? { accountId: input.defaultAccountId } : {};
  }

  async execute(params: CreateExternalInboxItemInput): Promise<CreateExternalInboxItemResult> {
    const input = validate(CreateExternalInboxItemSchema, params);
    const { locale } = input;
    const description = normalizeDescription(input.description);

    if (description === null) {
      return invalid(locale, 'DESCRIPTION_INVALID');
    }

    const amount =
      typeof input.amount === 'number' || typeof input.amount === 'string'
        ? parseLooseAmount(input.amount)
        : null;

    if (amount === null) {
      return invalid(locale, 'AMOUNT_INVALID');
    }

    const kind = normalizeKind(input.kind);

    if (kind === null) {
      return invalid(locale, 'KIND_INVALID');
    }

    const source = normalizeSource(input.source);

    if (source === null) {
      return invalid(locale, 'SOURCE_INVALID');
    }

    const date = input.date ?? input.today;

    if (!isInboxDateAllowed(date, input.today)) {
      return invalid(locale, 'DATE_OUT_OF_RANGE');
    }

    const target: OwnerAccess = { owner: input.owner, ownerId: input.ownerId };
    const access = input.accessibleOwners.find(
      (owner) => owner.owner === input.owner && owner.ownerId === input.ownerId,
    );

    if (!access) {
      throw new ForbiddenException({
        code: 'OWNER_FORBIDDEN',
        message: inboxExternalErrorMessage(locale, 'OWNER_FORBIDDEN'),
        statusCode: 403,
      });
    }

    if (access.archived) {
      return invalid(locale, 'OWNER_ARCHIVED');
    }

    const now = input.now ?? new Date();
    const rate = this.rateLimit.check(input.tokenId, now);

    if (!rate.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMIT_EXCEEDED',
          message: inboxExternalErrorMessage(locale, 'RATE_LIMIT_EXCEEDED'),
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const resolvedKind = kind ?? FinanceInboxKind.EXPENSE;
    const dedupKey = inboxDedupKey({
      amount,
      date,
      description,
      kind: resolvedKind,
      tokenId: input.tokenId,
    });
    const existing = await this.inboxRepository.findRecentApiItem({
      dedupKey,
      since: new Date(now.getTime() - INBOX_DEDUP_WINDOW_MS),
      tokenId: input.tokenId,
    });

    if (existing) {
      return {
        duplicate: true,
        id: existing.id,
        message: formatInboxMessage(locale, existing.description, existing.amount),
      };
    }

    const openCount = await this.inboxRepository.countOpenInboxItems([target]);

    if (openCount >= INBOX_OPEN_ITEM_LIMIT) {
      return invalid(locale, 'INBOX_FULL');
    }

    const matched = await this.resolveSourceSuggestion(source, resolvedKind, target);
    // Spec 166 FR 12: an unmatched source falls back to the token's default destination (cards take expenses only).
    const suggestion =
      matched.accountId || matched.creditCardId
        ? matched
        : this.defaultDestination(input, resolvedKind);

    const item = await this.inboxRepository.createInboxItem({
      accountId: suggestion.accountId ?? null,
      amount,
      categoryId: null,
      createdBy: input.userId,
      creditCardId: suggestion.creditCardId ?? null,
      currency: 'BRL',
      date,
      dedupKey,
      description,
      kind: resolvedKind,
      owner: input.owner,
      ownerId: input.ownerId,
      source: FinanceInboxSource.API,
      sourceText: source,
      tokenId: input.tokenId,
    });

    return {
      duplicate: false,
      id: item.id,
      message: formatInboxMessage(locale, description, amount),
    };
  }

  private async resolveSourceSuggestion(
    source: string | undefined,
    kind: FinanceInboxKind,
    target: OwnerAccess,
  ): Promise<{ accountId?: string; creditCardId?: string }> {
    if (!source) {
      return {};
    }

    if (kind === FinanceInboxKind.EXPENSE) {
      const cards: CreditCardEntity[] = await this.creditCardRepository.findCreditCards(
        [target],
        AccountStatus.ACTIVE,
      );
      const creditCardId = matchSource(
        source,
        cards.map((card) => ({ id: card.id, name: card.title })),
      );

      if (creditCardId) {
        return { creditCardId };
      }
    }

    const accounts: AccountEntity[] = await this.accountRepository.findAccounts([target]);
    const active = accounts
      .filter((account) => account.status === AccountStatus.ACTIVE)
      .map((account) => ({ id: account.id, name: account.name }));
    const accountId = matchSource(source, active);

    return accountId ? { accountId } : {};
  }
}

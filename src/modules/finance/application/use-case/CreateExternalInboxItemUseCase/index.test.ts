import { ForbiddenException, HttpException, UnprocessableEntityException } from '@nestjs/common';

import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxKind, FinanceInboxSource } from '@finance/domain/enum';
import { inboxDedupKey } from '@finance/domain/service/InboxExternal';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function body(overrides: Record<string, unknown> = {}) {
  return { ...mocks.baseInput, ...overrides };
}
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => caught);
}

describe('acceptance 8: expense with card match (spec 165)', () => {
  it('SHOULD create an EXPENSE item of 1234 cents with the matching card AND the pt-BR message', async () => {
    const result = await setup.execute(body());

    expect(result).toEqual({
      duplicate: false,
      id: mocks.createdItem.id,
      message: 'Para lançar: Padaria · R$ 12,34',
    });
    expect(mocks.creditCardRepository.findCreditCards).toHaveBeenCalledWith(
      [{ owner: OwnerType.USER, ownerId: mocks.userId }],
      'ACTIVE',
    );
    expect(mocks.accountRepository.findAccounts).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith({
      accountId: null,
      amount: 1234,
      categoryId: null,
      createdBy: mocks.userId,
      creditCardId: mocks.cardId,
      currency: 'BRL',
      date: '2026-12-16',
      dedupKey: inboxDedupKey({
        amount: 1234,
        date: '2026-12-16',
        description: 'Padaria',
        kind: FinanceInboxKind.EXPENSE,
        tokenId: mocks.tokenId,
      }),
      description: 'Padaria',
      kind: FinanceInboxKind.EXPENSE,
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      source: FinanceInboxSource.API,
      sourceText: 'Cartão Azul',
      tokenId: mocks.tokenId,
    });
  });

  it('SHOULD format the en-US message with dot decimals', async () => {
    const result = await setup.execute(body({ locale: 'en-US' }));

    expect(result.message).toBe('To record: Padaria · R$ 12.34');
  });

  it('SHOULD default the date to today AND the kind to EXPENSE', async () => {
    await setup.execute(body({ date: undefined, kind: undefined, source: undefined }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        date: '2026-12-17',
        kind: FinanceInboxKind.EXPENSE,
        sourceText: undefined,
      }),
    );
    expect(mocks.creditCardRepository.findCreditCards).not.toHaveBeenCalled();
    expect(mocks.accountRepository.findAccounts).not.toHaveBeenCalled();
  });

  it('SHOULD match an account only when no card matches AND keep sourceText', async () => {
    await setup.execute(body({ source: 'Conta Corrente' }));

    expect(mocks.accountRepository.findAccounts).toHaveBeenCalledWith([
      { owner: OwnerType.USER, ownerId: mocks.userId },
    ]);
    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: mocks.accountId,
        creditCardId: null,
        sourceText: 'Conta Corrente',
      }),
    );
  });

  it('SHOULD keep only sourceText when nothing matches OR the name is ambiguous', async () => {
    await setup.execute(body({ source: 'Cartão' }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: null,
        creditCardId: null,
        sourceText: 'Cartão',
      }),
    );
  });
});

describe('acceptance 9: income', () => {
  it('SHOULD create an INCOME item AND match only accounts', async () => {
    await setup.execute(body({ kind: 'INCOME', source: 'Conta Corrente' }));

    expect(mocks.creditCardRepository.findCreditCards).not.toHaveBeenCalled();
    expect(mocks.accountRepository.findAccounts).toHaveBeenCalled();
    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: mocks.accountId, kind: FinanceInboxKind.INCOME }),
    );
  });
});

describe('acceptance 10: dedup within 2 minutes', () => {
  it('SHOULD return 200 data with the existing item AND create nothing', async () => {
    const existing = new FinanceInboxItemEntityFixture().withAmount(1234).build();

    existing.description = 'Padaria';
    mocks.inboxRepository.findRecentApiItem.mockResolvedValueOnce(existing);

    const result = await setup.execute(body());

    expect(result).toEqual({
      duplicate: true,
      id: existing.id,
      message: 'Para lançar: Padaria · R$ 12,34',
    });
    expect(mocks.inboxRepository.findRecentApiItem).toHaveBeenCalledWith({
      dedupKey: inboxDedupKey({
        amount: 1234,
        date: '2026-12-16',
        description: 'Padaria',
        kind: FinanceInboxKind.EXPENSE,
        tokenId: mocks.tokenId,
      }),
      since: new Date(mocks.now.getTime() - 2 * 60 * 1000),
      tokenId: mocks.tokenId,
    });
    expect(mocks.inboxRepository.countOpenInboxItems).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });
});

describe('acceptance 13: rate limit', () => {
  it('SHOULD answer 429 on the 61st create within an hour with Retry-After data', async () => {
    for (let index = 0; index < 60; index += 1) {
      await setup.execute(body({ description: `Padaria ${index}`, source: undefined }));
    }

    const error = await rejection(
      setup.execute(body({ description: 'Padaria 61', source: undefined })),
    );

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect((error as HttpException).getResponse()).toMatchObject({
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSeconds: 3600,
    });
    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledTimes(60);
  });
});

describe('acceptance 17 AND owner checks', () => {
  it('SHOULD answer 422 OWNER_ARCHIVED for an archived family', async () => {
    const error = await rejection(
      setup.execute(body({ owner: OwnerType.FAMILY, ownerId: 'family-archived' })),
    );

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code: 'OWNER_ARCHIVED',
      message: 'Família arquivada',
      statusCode: 422,
    });
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 OWNER_FORBIDDEN when the owner is no longer readable', async () => {
    const error = await rejection(
      setup.execute(body({ owner: OwnerType.FAMILY, ownerId: 'family-gone' })),
    );

    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({
      code: 'OWNER_FORBIDDEN',
      message: 'Sem acesso a este destino',
      statusCode: 403,
    });
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 INBOX_FULL at 500 open items of the owner', async () => {
    mocks.inboxRepository.countOpenInboxItems.mockResolvedValueOnce(500);

    const error = await rejection(setup.execute(body()));

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code: 'INBOX_FULL',
      statusCode: 422,
    });
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });
});

describe('validation (422 with a readable one-line message)', () => {
  it.each([
    ['a missing description', { description: undefined }, 'DESCRIPTION_INVALID'],
    ['a blank description', { description: '   ' }, 'DESCRIPTION_INVALID'],
    ['a 101-character description', { description: 'x'.repeat(101) }, 'DESCRIPTION_INVALID'],
    ['zero amount', { amount: 0 }, 'AMOUNT_INVALID'],
    ['negative amount', { amount: -1 }, 'AMOUNT_INVALID'],
    ['an unparsable amount', { amount: 'abc' }, 'AMOUNT_INVALID'],
    ['an amount over the limit', { amount: '100000000.01' }, 'AMOUNT_INVALID'],
    ['an unknown kind', { kind: 'TRANSFER' }, 'KIND_INVALID'],
    ['a 101-character source', { source: 'x'.repeat(101) }, 'SOURCE_INVALID'],
    ['a non-string source', { source: 42 }, 'SOURCE_INVALID'],
    ['an invalid date', { date: '2026-02-30' }, 'DATE_OUT_OF_RANGE'],
    ['a date over 1 year ahead', { date: '2028-12-17' }, 'DATE_OUT_OF_RANGE'],
    ['a date over 1 year before', { date: '2025-12-16' }, 'DATE_OUT_OF_RANGE'],
  ])('SHOULD reject %s', async (_label, overrides, code) => {
    const error = await rejection(setup.execute(body(overrides)));

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code,
      statusCode: 422,
    });
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD accept a blank optional source as absent AND trims description and source', async () => {
    await setup.execute(body({ description: '  Padaria  ', source: '  ' }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Padaria', sourceText: undefined }),
    );
  });

  it('SHOULD accept dates exactly 1 year away AND numeric amounts', async () => {
    await setup.execute(body({ amount: 12.34, date: '2027-12-17' }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1234, date: '2027-12-17' }),
    );
  });
});

describe('spec 166 FR 12: token default destination', () => {
  it('SHOULD use the default card for an unmatched expense source', async () => {
    mocks.creditCardRepository.findCreditCards.mockResolvedValueOnce([]);
    mocks.accountRepository.findAccounts.mockResolvedValueOnce([]);

    await setup.execute(body({ defaultCreditCardId: 'card-default', source: 'Unknown' }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: null, creditCardId: 'card-default' }),
    );
  });

  it('SHOULD use the default account for an income AND ignore the default card', async () => {
    await setup.execute(
      body({
        defaultAccountId: 'account-default',
        defaultCreditCardId: 'card-default',
        kind: 'INCOME',
        source: undefined,
      }),
    );

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'account-default', creditCardId: null }),
    );
  });

  it('SHOULD let a matched source win over the default', async () => {
    await setup.execute(body({ defaultAccountId: 'account-default', source: 'Cartão Azul' }));

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: null, creditCardId: mocks.cardId }),
    );
  });
});

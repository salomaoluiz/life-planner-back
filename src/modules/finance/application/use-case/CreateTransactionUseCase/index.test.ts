import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { INT4_MAX } from '@finance/application/dto/FinanceCommon';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD check consistency, then create the transaction with integer cents AND return it', async () => {
  const result = await setup.execute(mocks.input);

  expect(mocks.ensureConsistency.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.input.accessibleOwners,
    accountId: mocks.input.accountId,
    blockArchivedAccount: true,
    blockArchivedCategory: true,
    categoryId: mocks.input.categoryId,
    creditCardId: undefined,
    owner: mocks.input.owner,
    ownerId: mocks.input.ownerId,
    type: mocks.input.type,
  });
  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith({
    accountId: mocks.input.accountId,
    categoryId: mocks.input.categoryId,
    creditCardId: undefined,
    currency: 'BRL',
    date: '2026-10-03',
    description: 'Weekly groceries',
    invoiceMonth: undefined,
    owner: OwnerType.USER,
    ownerId: mocks.input.ownerId,
    paid: true,
    type: mocks.input.type,
    value: 23490,
  });
  expect(result).toEqual({ overLimit: false, transaction: mocks.transaction });
  expect(mocks.compute.execute).not.toHaveBeenCalled();
});

it('SHOULD trim the description AND accept the maximum value', async () => {
  await setup.execute({ ...mocks.input, description: '  Lunch ', value: INT4_MAX });

  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ description: 'Lunch', value: INT4_MAX }),
  );
});

it('SHOULD throw Forbidden (403) BEFORE any lookup WHEN the owner is not accessible', async () => {
  await expect(
    setup.execute({ ...mocks.input, owner: OwnerType.FAMILY, ownerId: 'pending-invite-family' }),
  ).rejects.toThrow(ForbiddenException);
  expect(mocks.ensureConsistency.execute).not.toHaveBeenCalled();
  expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
});

it.each([
  ['NotFound (account / category missing)', new NotFoundException()],
  ['BadRequest (owner or type mismatch)', new BadRequestException()],
])('SHOULD create nothing WHEN the consistency check throws %s', async (_label, error) => {
  mocks.ensureConsistency.execute.mockRejectedValueOnce(error);

  await expect(setup.execute(mocks.input)).rejects.toThrow(error);
  expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
});

it.each([
  ['a fractional value', { value: 12.5 }],
  ['zero', { value: 0 }],
  ['a negative value', { value: -100 }],
  ['a value above int4', { value: INT4_MAX + 1 }],
  ['a string value', { value: '100' }],
  ['an empty description', { description: '  ' }],
  ['a 201-character description', { description: 'a'.repeat(201) }],
  ['an impossible date', { date: '2026-02-30' }],
  ['month 13', { date: '2026-13-01' }],
  ['a date without zero padding', { date: '2026-10-3' }],
  ['an ISO timestamp', { date: '2026-10-03T10:00:00.000Z' }],
  ['a Date-like number', { date: 20261003 }],
  ['an unknown type', { type: 'TRANSFER' }],
])('SHOULD throw ValidationError WHEN the input has %s', async (_label, patch) => {
  await expect(setup.execute({ ...mocks.input, ...patch } as never)).rejects.toThrow(
    ValidationError,
  );
  expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
});

it('SHOULD accept a leap day', async () => {
  await setup.execute({ ...mocks.input, date: '2024-02-29' });

  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ date: '2024-02-29' }),
  );
});

it('SHOULD propagate Unprocessable (422) WHEN the account is archived AND create nothing', async () => {
  mocks.ensureConsistency.execute.mockRejectedValueOnce(
    new UnprocessableEntityException('Account is archived'),
  );

  await expect(setup.execute(mocks.input)).rejects.toThrow(UnprocessableEntityException);
  expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
});

describe('card purchases (spec 029)', () => {
  function cardInput() {
    return {
      ...mocks.input,
      accountId: undefined,
      creditCardId: mocks.card.id,
      date: '2026-10-31',
    };
  }

  beforeEach(() => {
    mocks.ensureConsistency.execute.mockResolvedValue({ card: mocks.card });
  });

  it('SHOULD store the invoice month computed from the date AND the closing day', async () => {
    await setup.execute(cardInput());
    await setup.execute({ ...cardInput(), date: '2026-11-01' });
    await setup.execute({ ...cardInput(), date: '2026-12-03' });

    const months = mocks.transactionRepository.createTransaction.mock.calls.map(
      ([params]) => params.invoiceMonth,
    );

    expect(months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: undefined, creditCardId: mocks.card.id }),
    );
  });

  describe('projected (spec 096)', () => {
    it('SHOULD create a projected card expense', async () => {
      await setup.execute({ ...cardInput(), projected: true });

      expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ creditCardId: mocks.card.id, projected: true }),
      );
    });

    it('SHOULD refuse projected on an account row', async () => {
      mocks.ensureConsistency.execute.mockResolvedValue({ account: mocks.account });

      await expect(setup.execute({ ...mocks.input, projected: true })).rejects.toThrow(
        new UnprocessableEntityException('Projected is only for card expenses'),
      );
      expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
    });

    it('SHOULD refuse projected on a card income', async () => {
      await expect(
        setup.execute({ ...cardInput(), projected: true, type: TransactionType.INCOME }),
      ).rejects.toThrow(new UnprocessableEntityException('Projected is only for card expenses'));
      expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
    });
  });

  describe('chosen invoice (spec 095)', () => {
    it('SHOULD store the chosen next invoice instead of the computed one', async () => {
      await setup.execute({ ...cardInput(), date: '2026-10-30', invoiceMonth: '2026-11' });

      expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ invoiceMonth: '2026-11' }),
      );
    });

    it('SHOULD accept the previous invoice AND the computed one', async () => {
      await setup.execute({ ...cardInput(), date: '2026-10-30', invoiceMonth: '2026-09' });
      await setup.execute({ ...cardInput(), date: '2026-10-30', invoiceMonth: '2026-10' });

      const months = mocks.transactionRepository.createTransaction.mock.calls.map(
        ([params]) => params.invoiceMonth,
      );

      expect(months).toEqual(['2026-09', '2026-10']);
    });

    it('SHOULD refuse a month more than one away from the computed one AND create nothing', async () => {
      await expect(
        setup.execute({ ...cardInput(), date: '2026-10-30', invoiceMonth: '2026-12' }),
      ).rejects.toThrow(new UnprocessableEntityException('Invoice is not available for this date'));
      expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
    });

    it('SHOULD refuse an invoice month on an account transaction', async () => {
      mocks.ensureConsistency.execute.mockResolvedValue({ account: mocks.account });

      await expect(setup.execute({ ...mocks.input, invoiceMonth: '2026-10' })).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
    });

    it('SHOULD wrap the year WHEN the computed invoice is December', async () => {
      await setup.execute({ ...cardInput(), date: '2026-12-20', invoiceMonth: '2027-01' });

      expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ invoiceMonth: '2027-01' }),
      );
    });
  });

  it('SHOULD answer overLimit false WHEN the card used stays within the limit', async () => {
    expect((await setup.execute(cardInput())).overLimit).toBe(false);
  });

  it('SHOULD answer overLimit true (and still save) WHEN used passes the limit', async () => {
    mocks.compute.execute.mockResolvedValue([{ invoices: { projectedUsed: 0, used: 10_001 } }]);

    const result = await setup.execute(cardInput());

    expect(result.overLimit).toBe(true);
    expect(result.invoiceData).toEqual([{ invoices: { projectedUsed: 0, used: 10_001 } }]);
    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledTimes(1);
  });

  it('SHOULD flag overLimit WHEN projected purchases push the card over the limit (spec 096)', async () => {
    mocks.compute.execute.mockResolvedValue([{ invoices: { projectedUsed: 6000, used: 5000 } }]);

    expect((await setup.execute(cardInput())).overLimit).toBe(true);
  });

  it.each([
    ['both accountId and creditCardId', { accountId: 'acc-1', creditCardId: 'card-1' }],
    ['neither', { accountId: undefined, creditCardId: undefined }],
  ])('SHOULD throw ValidationError WHEN the input has %s', async (_label, patch) => {
    await expect(setup.execute({ ...mocks.input, ...patch })).rejects.toThrow(ValidationError);
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD propagate the rejection of an INCOME on a card (400) and an archived card (422)', async () => {
    mocks.ensureConsistency.execute.mockRejectedValueOnce(new BadRequestException());
    await expect(setup.execute({ ...cardInput(), type: TransactionType.INCOME })).rejects.toThrow(
      BadRequestException,
    );

    mocks.ensureConsistency.execute.mockRejectedValueOnce(
      new UnprocessableEntityException('Credit card is archived'),
    );
    await expect(setup.execute(cardInput())).rejects.toThrow(UnprocessableEntityException);
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });
});

describe('paid status (spec 033)', () => {
  it('SHOULD default paid to false WHEN the account row is dated after today', async () => {
    await setup.execute({ ...mocks.input, date: '2026-10-20' });

    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paid: false }),
    );
  });

  it('SHOULD keep an explicit paid AND default paid to true WHEN dated today', async () => {
    await setup.execute({ ...mocks.input, date: '2026-10-20', paid: true });
    await setup.execute({ ...mocks.input, date: '2026-10-15' });

    expect(mocks.transactionRepository.createTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ paid: true }),
    );
    expect(mocks.transactionRepository.createTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ paid: true }),
    );
  });

  it('SHOULD send no paid for a card purchase AND refuse one (422)', async () => {
    const card = { ...mocks.input, accountId: undefined, creditCardId: 'card-id' };

    await setup.execute(card);
    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ paid: undefined }),
    );

    await expect(setup.execute({ ...card, paid: false })).rejects.toThrow(
      new UnprocessableEntityException('Card purchases follow their invoice'),
    );
  });
});

describe('currency (spec 040)', () => {
  it('SHOULD create the row in the currency of the account WHEN none is sent', async () => {
    mocks.ensureConsistency.execute.mockResolvedValueOnce({
      account: { ...mocks.account, currency: 'USD' },
    });

    await setup.execute(mocks.input);

    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD' }),
    );
  });

  it('SHOULD create the row in the currency of the card for a card purchase', async () => {
    mocks.ensureConsistency.execute.mockResolvedValueOnce({
      card: { ...mocks.card, currency: 'EUR' },
    });
    mocks.compute.execute.mockResolvedValueOnce([{ invoices: { projectedUsed: 0, used: 0 } }]);

    await setup.execute({ ...mocks.input, accountId: undefined, creditCardId: mocks.card.id });

    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'EUR' }),
    );
  });

  it('SHOULD ask the consistency check to match the sent currency AND write nothing WHEN it refuses', async () => {
    mocks.ensureConsistency.execute.mockRejectedValueOnce(
      new UnprocessableEntityException('Transaction currency must match the account currency'),
    );

    await expect(setup.execute({ ...mocks.input, currency: 'USD' })).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(mocks.ensureConsistency.execute).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD' }),
    );
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD answer 400 WHEN the currency is not supported', async () => {
    await expect(setup.execute({ ...mocks.input, currency: 'XYZ' as never })).rejects.toThrow(
      ValidationError,
    );
  });
});

it('SHOULD throw 422 "Family is archived" WHEN the owner is archived (spec 042)', async () => {
  const input = mocks.input;
  const accessibleOwners = input.accessibleOwners.map((access) => ({ ...access, archived: true }));

  await expect(setup.execute({ ...input, accessibleOwners })).rejects.toMatchObject({
    message: 'Family is archived',
    status: 422,
  });
});

it('SHOULD pass the tag names to the repository AND reject 11 tags or a 31-character tag', async () => {
  await setup.execute({ ...mocks.input, tags: ['fixo', 'viagem'] });

  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ tags: ['fixo', 'viagem'] }),
  );
  await expect(
    setup.execute({ ...mocks.input, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }),
  ).rejects.toThrow(ValidationError);
  await expect(setup.execute({ ...mocks.input, tags: ['x'.repeat(31)] })).rejects.toThrow(
    ValidationError,
  );
});

it('SHOULD pass the notes to the repository (spec 059)', async () => {
  await setup.execute({ ...mocks.input, notes: ' Casa → Aeroporto ' });

  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ notes: 'Casa → Aeroporto' }),
  );
});

it('SHOULD turn whitespace-only notes into null (spec 059)', async () => {
  await setup.execute({ ...mocks.input, notes: '   ' });

  expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ notes: null }),
  );
});

describe('inbox recording (spec 165)', () => {
  function inboxItem(owner: OwnerType = OwnerType.USER, ownerId = mocks.input.ownerId) {
    return new FinanceInboxItemEntity({
      ...new FinanceInboxItemEntityFixture().build(),
      owner,
      ownerId,
    });
  }

  it('SHOULD verify the item is readable AND pass its id and the recorder to the repository', async () => {
    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(inboxItem());

    await setup.execute({ ...mocks.input, inboxItemId: 'inbox-1', recordedBy: 'user-1' });

    expect(mocks.inboxRepository.findInboxItemById).toHaveBeenCalledWith('inbox-1');
    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ inboxItemId: 'inbox-1', recordedBy: 'user-1' }),
    );
  });

  it('SHOULD refuse a GOAL item AND create nothing (spec 168)', async () => {
    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
      ...inboxItem(),
      source: 'GOAL',
    });

    await expect(
      setup.execute({ ...mocks.input, inboxItemId: 'inbox-1', recordedBy: 'user-1' }),
    ).rejects.toMatchObject({ response: { code: 'INBOX_ITEM_KIND_MISMATCH' } });
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 AND create nothing WHEN the item is missing or belongs to another owner', async () => {
    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(undefined);

    await expect(
      setup.execute({ ...mocks.input, inboxItemId: 'missing', recordedBy: 'user-1' }),
    ).rejects.toThrow(NotFoundException);
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();

    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(
      inboxItem(OwnerType.FAMILY, 'other-family'),
    );

    await expect(
      setup.execute({ ...mocks.input, inboxItemId: 'inbox-2', recordedBy: 'user-1' }),
    ).rejects.toThrow(NotFoundException);
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 AND create nothing WHEN the item belongs to an archived family', async () => {
    const family = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-family' };

    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(
      inboxItem(OwnerType.FAMILY, 'archived-family'),
    );

    await expect(
      setup.execute({
        ...mocks.input,
        accessibleOwners: [...mocks.input.accessibleOwners, family],
        inboxItemId: 'inbox-3',
        recordedBy: 'user-1',
      }),
    ).rejects.toMatchObject({ message: 'Family is archived', status: 422 });
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD NOT read any inbox item WHEN the input has no inboxItemId', async () => {
    await setup.execute(mocks.input);

    expect(mocks.inboxRepository.findInboxItemById).not.toHaveBeenCalled();
  });
});

describe('local currency (spec 145)', () => {
  const trip = { currency: 'EUR', id: 'trip-1', owner: OwnerType.USER, ownerId: 'owner-1' };
  const local = {
    fxRate: '6.123400',
    fxRateSource: 'AWESOMEAPI' as const,
    originalAmount: 3850,
    originalCurrency: 'EUR' as const,
  };
  function input() {
    return {
      ...mocks.input,
      accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'owner-1' }],
      local,
      owner: OwnerType.USER,
      ownerId: 'owner-1',
      trip,
      value: 23575,
    };
  }

  async function codeOf(promise: Promise<unknown>): Promise<unknown> {
    try {
      await promise;
    } catch (error) {
      return (error as { getResponse: () => { code?: string } }).getResponse().code;
    }

    return undefined;
  }

  it('SHOULD store the row with the local data WHEN value = amount × rate (EUR 38.50 at 6.1234 = R$ 235.75)', async () => {
    await setup.execute(input());

    expect(mocks.transactionRepository.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ local, tripId: 'trip-1', value: 23575 }),
    );
  });

  it('SHOULD answer 422 LOCAL_AMOUNT_MISMATCH WHEN the value is not amount × rate AND write nothing', async () => {
    expect(await codeOf(setup.execute({ ...input(), value: 23576 }))).toBe('LOCAL_AMOUNT_MISMATCH');
    expect(mocks.transactionRepository.createTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 LOCAL_CURRENCY_REQUIRES_TRIP without a trip', async () => {
    expect(await codeOf(setup.execute({ ...input(), trip: undefined }))).toBe(
      'LOCAL_CURRENCY_REQUIRES_TRIP',
    );
  });

  it('SHOULD answer 422 LOCAL_CURRENCY_NOT_TRIP_CURRENCY for another currency, BRL or a national trip', async () => {
    const other = { ...local, originalCurrency: 'USD' as const };

    expect(await codeOf(setup.execute({ ...input(), local: other }))).toBe(
      'LOCAL_CURRENCY_NOT_TRIP_CURRENCY',
    );
    expect(await codeOf(setup.execute({ ...input(), trip: { ...trip, currency: null } }))).toBe(
      'LOCAL_CURRENCY_NOT_TRIP_CURRENCY',
    );
  });

  it('SHOULD answer 422 LOCAL_CURRENCY_SOURCE_NOT_BRL WHEN the source is in another currency', async () => {
    mocks.ensureConsistency.execute.mockResolvedValue({
      account: { ...mocks.account, currency: 'EUR' },
    });

    expect(await codeOf(setup.execute(input()))).toBe('LOCAL_CURRENCY_SOURCE_NOT_BRL');
  });

  it('SHOULD answer 400 for a rate over the limit', async () => {
    await expect(
      setup.execute({ ...input(), local: { ...local, fxRate: '100001' } }),
    ).rejects.toThrow(BadRequestException);
  });
});

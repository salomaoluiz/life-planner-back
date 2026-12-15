import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { linkFactsFixture } from '@finance/domain/entity/mocks/settlementRow.fixture';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';

import { owners, setup, spies } from './index.mocks';

const input = {
  accessibleOwners: owners,
  currency: 'BRL',
  direction: SettlementDirection.IN,
  transactionId: 'row-1',
  tripId: 'trip-1',
};

describe('execute', () => {
  it('SHOULD link a valid row AND answer the values the settlement takes from it', async () => {
    spies.findLinkFacts.mockResolvedValue(linkFactsFixture());
    spies.linkRow.mockResolvedValue({ previousCategoryId: 'category-1' });
    spies.findRow.mockResolvedValue({ accountName: 'Checking' });

    await expect(setup.execute(input)).resolves.toEqual({
      accountId: 'account-1',
      accountName: 'Checking',
      date: '2027-03-22',
      previousCategoryId: 'category-1',
      transactionId: 'row-1',
      value: 50000,
    });
    expect(spies.linkRow).toHaveBeenCalledWith({
      direction: SettlementDirection.IN,
      id: 'row-1',
      tripId: 'trip-1',
    });
  });

  it('SHOULD answer 404 for a row the caller cannot read', async () => {
    spies.findLinkFacts.mockResolvedValue(linkFactsFixture({ ownerId: 'other' }));

    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD answer 422 SETTLEMENT_LINK_INVALID with the reason', async () => {
    spies.findLinkFacts.mockResolvedValue(linkFactsFixture({ transfer: true }));

    await expect(setup.execute(input)).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SETTLEMENT_LINK_INVALID', reason: 'TRANSFER' }),
    });
    expect(spies.linkRow).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the row of an archived family', async () => {
    spies.findLinkFacts.mockResolvedValue(linkFactsFixture());

    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: 'USER' as never, ownerId: 'user-1' }],
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ reason: 'OWNER_NOT_ALLOWED' }),
    });
  });
});

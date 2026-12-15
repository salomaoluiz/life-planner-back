import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { settlementAccountFixture } from '@finance/domain/entity/mocks/settlementRow.fixture';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { owners, setup, spies } from './index.mocks';

const input = {
  accessibleOwners: owners,
  accountId: 'account-1',
  currency: 'BRL',
  date: '2027-03-22',
  description: 'Settlement · Ana',
  direction: SettlementDirection.IN,
  notes: null,
  tripId: 'trip-1',
  value: 50000,
};

describe('execute', () => {
  it('SHOULD create the locked row in a writable account of the same currency', async () => {
    spies.findAccount.mockResolvedValue(settlementAccountFixture());
    spies.createRow.mockResolvedValue('row-1');

    await expect(setup.execute(input)).resolves.toEqual({
      accountId: 'account-1',
      accountName: 'Checking',
      transactionId: 'row-1',
    });
    expect(spies.createRow).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'account-1', tripId: 'trip-1', value: 50000 }),
    );
  });

  it('SHOULD answer 404 for an unknown account', async () => {
    spies.findAccount.mockResolvedValue(null);

    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD answer 403 for an account of another owner', async () => {
    spies.findAccount.mockResolvedValue(settlementAccountFixture({ ownerId: 'other' }));

    await expect(setup.execute(input)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('SHOULD refuse an archived account', async () => {
    spies.findAccount.mockResolvedValue(settlementAccountFixture({ archived: true }));

    await expect(setup.execute(input)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD refuse an account in another currency', async () => {
    spies.findAccount.mockResolvedValue(settlementAccountFixture({ currency: 'USD' }));

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SETTLEMENT_ACCOUNT_CURRENCY' }),
    });
  });

  it('SHOULD refuse an account of an archived family', async () => {
    spies.findAccount.mockResolvedValue(
      settlementAccountFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

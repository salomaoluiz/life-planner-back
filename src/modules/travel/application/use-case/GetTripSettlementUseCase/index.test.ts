import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';
import { TripStatus } from '@travel/domain/enum';

import { owners, settlementSpies, setup, spies, tripFixture } from './index.mocks';

describe('execute', () => {
  it('SHOULD read a settlement of a readable trip', async () => {
    settlementSpies.find.mockResolvedValue(settlementFixture());

    const result = await setup.execute({
      accessibleOwners: owners,
      id: 'settlement-1',
      write: false,
    });

    expect(result.id).toBe('settlement-1');
  });

  it('SHOULD answer 404 for an unknown settlement', async () => {
    settlementSpies.find.mockResolvedValue(null);

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', write: false }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse a write on a CANCELLED trip', async () => {
    settlementSpies.find.mockResolvedValue(settlementFixture());
    spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'settlement-1', write: true }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD allow a read on a CANCELLED trip', async () => {
    settlementSpies.find.mockResolvedValue(settlementFixture());
    spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'settlement-1', write: false }),
    ).resolves.toBeDefined();
  });
});

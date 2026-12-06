import { BadRequestException } from '@nestjs/common';

import { TripStatus } from '@travel/domain/enum';

import { owners, setup, spies, tripFixture } from './index.mocks';

describe('execute', () => {
  it('SHOULD page the candidates AND give the default selection on the first page', async () => {
    spies.listCandidates.mockResolvedValue({
      hasMore: true,
      items: [
        tripFixture({
          endDate: '2027-02-10',
          id: 'a',
          startDate: '2027-02-01',
          status: TripStatus.DONE,
        }),
        tripFixture({ id: 'b', status: TripStatus.CANCELLED }),
      ],
    });

    const result = await setup.execute({ accessibleOwners: owners });

    expect(result.defaultIds).toEqual(['a']);
    expect(result.nextCursor).toBe('2027-04-12|b');
    expect(spies.listCandidates).toHaveBeenCalledWith({ cursor: undefined, limit: 30, owners });
  });

  it('SHOULD give no default AND no next cursor on a later last page', async () => {
    spies.listCandidates.mockResolvedValue({ hasMore: false, items: [tripFixture({ id: 'a' })] });

    const result = await setup.execute({ accessibleOwners: owners, cursor: '2027-04-01|x' });

    expect(result).toMatchObject({ defaultIds: [], nextCursor: null });
  });

  it('SHOULD refuse an invalid cursor', async () => {
    await expect(setup.execute({ accessibleOwners: owners, cursor: 'bad' })).rejects.toThrow(
      BadRequestException,
    );
  });
});

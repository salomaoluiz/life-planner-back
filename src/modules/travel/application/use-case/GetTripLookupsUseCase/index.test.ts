import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const mine = {
  color: '#112233',
  icon: 'airplane',
  id: 't1',
  name: 'Lisbon',
  owner: OwnerType.USER,
  ownerId: 'user-1',
};
const theirs = { ...mine, id: 't2', ownerId: 'user-2' };

describe('GetTripLookupsUseCase (spec 144 rule 20)', () => {
  it('SHOULD read the distinct ids with ONE query AND drop the trips the caller cannot read', async () => {
    spies.findLookups.mockResolvedValue([mine, theirs]);

    await expect(
      setup.execute({ accessibleOwners: owners, ids: ['t1', 't1', 't2'] }),
    ).resolves.toEqual([mine]);
    expect(spies.findLookups).toHaveBeenCalledTimes(1);
    expect(spies.findLookups).toHaveBeenCalledWith(['t1', 't2']);
  });

  it('SHOULD answer an empty list for no ids', async () => {
    spies.findLookups.mockResolvedValue([]);

    await expect(setup.execute({ accessibleOwners: owners, ids: [] })).resolves.toEqual([]);
  });
});

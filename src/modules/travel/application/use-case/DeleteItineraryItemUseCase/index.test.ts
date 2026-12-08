import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  archivedFamily,
  itinerarySpies,
  owners,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

describe('DeleteItineraryItemUseCase', () => {
  it('SHOULD delete the item AND renumber the day', async () => {
    await setup.execute({ accessibleOwners: owners, id: 'b' });

    expect(itinerarySpies.deleteItem).toHaveBeenCalledWith('b');
    expect(itinerarySpies.setOrder).toHaveBeenCalledWith(['a', 'c']);
  });

  it('SHOULD answer 404 for a missing item', async () => {
    itinerarySpies.findItem.mockResolvedValue(null);

    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('SHOULD refuse on an archived family', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: 'FAMILY' as never, ownerId: 'fam-1' }),
    );

    await expect(setup.execute({ accessibleOwners: archivedFamily, id: 'b' })).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(itinerarySpies.deleteItem).not.toHaveBeenCalled();
  });
});

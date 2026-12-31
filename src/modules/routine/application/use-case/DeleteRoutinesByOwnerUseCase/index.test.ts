import { roomSpies, setup, spies } from './index.mocks';

describe('DeleteRoutinesByOwnerUseCase', () => {
  it('SHOULD delete the routines of the owner AND return how many', async () => {
    spies.deleteByOwner.mockResolvedValue(3);

    await expect(setup.execute({ owner: 'FAMILY' as never, ownerId: 'fam-1' })).resolves.toBe(3);
    expect(spies.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'fam-1');
  });

  it('SHOULD delete the rooms and the seed record of the owner AFTER the routines', async () => {
    const order: string[] = [];

    spies.deleteByOwner.mockImplementation(async () => {
      order.push('routines');

      return 1;
    });
    roomSpies.deleteByOwner.mockImplementation(async () => {
      order.push('rooms');

      return 7;
    });

    await setup.execute({ owner: 'USER' as never, ownerId: 'user-1' });

    expect(roomSpies.deleteByOwner).toHaveBeenCalledWith('USER', 'user-1');
    expect(order).toEqual(['routines', 'rooms']);
  });

  it('SHOULD answer 400 for a missing owner id', async () => {
    await expect(setup.execute({ owner: 'USER' as never, ownerId: '' })).rejects.toMatchObject({
      status: 400,
    });
    expect(roomSpies.deleteByOwner).not.toHaveBeenCalled();
  });
});

import { setup, spies } from './index.mocks';

describe('DeleteRoutinesByOwnerUseCase', () => {
  it('SHOULD delete the routines of the owner AND return how many', async () => {
    spies.deleteByOwner.mockResolvedValue(3);

    await expect(setup.execute({ owner: 'FAMILY' as never, ownerId: 'fam-1' })).resolves.toBe(3);
    expect(spies.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'fam-1');
  });

  it('SHOULD answer 400 for a missing owner id', async () => {
    await expect(setup.execute({ owner: 'USER' as never, ownerId: '' })).rejects.toMatchObject({
      status: 400,
    });
  });
});

import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { seedIfNeeded } from './index';

describe('seedIfNeeded', () => {
  it('SHOULD seed the 7 rooms in pt-BR when the owner has no seed record', async () => {
    const rooms = routineRoomRepositorySpies();

    rooms.findSeed.mockResolvedValue(null);
    rooms.seed.mockResolvedValue([]);

    await seedIfNeeded(rooms, OwnerType.USER, 'user-1', 'pt-BR');

    const writes = rooms.seed.mock.calls[0][2] as { name: string }[];

    expect(rooms.seed).toHaveBeenCalledWith(OwnerType.USER, 'user-1', expect.any(Array));
    expect(writes).toHaveLength(7);
    expect(writes[0].name).toBe('Cozinha');
  });

  it('SHOULD fall back to en-US for an unknown locale', async () => {
    const rooms = routineRoomRepositorySpies();

    rooms.findSeed.mockResolvedValue(null);
    rooms.seed.mockResolvedValue([]);

    await seedIfNeeded(rooms, OwnerType.FAMILY, 'fam-1', 'fr-FR');

    expect((rooms.seed.mock.calls[0][2] as { name: string }[])[0].name).toBe('Kitchen');
  });

  it('SHOULD return null AND not seed when the owner was seeded already', async () => {
    const rooms = routineRoomRepositorySpies();

    await expect(seedIfNeeded(rooms, OwnerType.USER, 'user-1', 'pt-BR')).resolves.toBeNull();
    expect(rooms.seed).not.toHaveBeenCalled();
  });
});

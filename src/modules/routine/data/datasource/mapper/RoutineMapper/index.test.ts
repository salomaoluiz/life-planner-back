import { toRoutineEntity } from './index';

describe('toRoutineEntity', () => {
  it('SHOULD map the snake_case row to the entity', () => {
    const at = new Date('2026-12-21T10:00:00.000Z');

    expect(
      toRoutineEntity({
        archived_at: null,
        color: '#4F5BD5',
        created_at: at,
        creator_id: 'user-1',
        description: 'Chores',
        icon: 'clock-outline',
        id: 'r-1',
        name: 'House',
        owner: 'FAMILY',
        owner_id: 'fam-1',
        updated_at: at,
      }),
    ).toEqual({
      archivedAt: null,
      color: '#4F5BD5',
      createdAt: at,
      creatorId: 'user-1',
      description: 'Chores',
      icon: 'clock-outline',
      id: 'r-1',
      name: 'House',
      owner: 'FAMILY',
      ownerId: 'fam-1',
      updatedAt: at,
    });
  });
});

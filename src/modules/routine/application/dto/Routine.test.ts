import { encodeRoutineCursor } from '@routine/domain/service/RoutineCursor';

import {
  CreateRoutineSchema,
  CreateTaskSchema,
  ListRoutinesSchema,
  OwnerPurgeSchema,
  RemoveAssigneesSchema,
  UpdateRoutineSchema,
  UpdateTaskSchema,
} from './Routine';

const context = { accessibleOwners: [{ owner: 'USER', ownerId: 'u1' }], userId: 'u1' };

describe('routine DTOs', () => {
  describe('CreateRoutineSchema', () => {
    const base = { ...context, name: ' House ', ownerId: 'u1', ownerType: 'USER' };

    it('SHOULD trim the name AND upper case the color', () => {
      const parsed = CreateRoutineSchema.parse({ ...base, color: '#0e6b4f', description: '' });

      expect(parsed).toMatchObject({ color: '#0E6B4F', description: null, name: 'House' });
    });

    it.each([
      ['an empty name', { name: '  ' }],
      ['a 61 character name', { name: 'a'.repeat(61) }],
      ['a bad color', { color: 'red' }],
      ['a 501 character description', { description: 'a'.repeat(501) }],
      ['an unknown field', { extra: 1 }],
      ['an unknown owner type', { ownerType: 'X' }],
    ])('SHOULD refuse %s', (_name, patch) => {
      expect(CreateRoutineSchema.safeParse({ ...base, ...patch }).success).toBe(false);
    });

    it('SHOULD accept the 60 character boundary', () => {
      expect(CreateRoutineSchema.safeParse({ ...base, name: 'a'.repeat(60) }).success).toBe(true);
    });
  });

  describe('UpdateRoutineSchema', () => {
    const base = { ...context, id: 'r-1' };

    it.each([
      ['fields', { name: 'New' }],
      ['null description', { description: null }],
      ['archived alone', { archived: true }],
      ['the move alone', { ownerId: 'fam-1', ownerType: 'FAMILY' }],
    ])('SHOULD accept %s', (_name, patch) => {
      expect(UpdateRoutineSchema.safeParse({ ...base, ...patch }).success).toBe(true);
    });

    it.each([
      ['nothing', {}],
      ['archived with a field', { archived: true, name: 'New' }],
      ['a move with a field', { name: 'New', ownerId: 'fam-1', ownerType: 'FAMILY' }],
      ['archived with a move', { archived: false, ownerId: 'fam-1', ownerType: 'FAMILY' }],
      ['half a move', { ownerType: 'FAMILY' }],
    ])('SHOULD refuse %s', (_name, patch) => {
      expect(UpdateRoutineSchema.safeParse({ ...base, ...patch }).success).toBe(false);
    });
  });

  describe('ListRoutinesSchema', () => {
    it('SHOULD default archived to false AND decode nothing without a cursor', () => {
      expect(ListRoutinesSchema.parse({ accessibleOwners: [] })).toMatchObject({ archived: false });
    });

    it('SHOULD accept a real cursor AND refuse garbage', () => {
      const cursor = encodeRoutineCursor({ id: 'r-1', key: 'house' });

      expect(ListRoutinesSchema.safeParse({ accessibleOwners: [], cursor }).success).toBe(true);
      expect(ListRoutinesSchema.safeParse({ accessibleOwners: [], cursor: 'xx' }).success).toBe(
        false,
      );
    });
  });

  describe('CreateTaskSchema', () => {
    const base = {
      ...context,
      clock: { minutes: 600, today: '2026-12-23' },
      frequency: { kind: 'ONCE' },
      loadMemberIds: async () => ['u1'],
      name: ' Trash ',
      routineId: 'r-1',
      startDate: '2026-12-21',
      time: { kind: 'ANY' },
    };

    it('SHOULD default the assignees AND trim the name AND clear an empty note', () => {
      expect(CreateTaskSchema.parse({ ...base, notes: '' })).toMatchObject({
        assigneeIds: [],
        name: 'Trash',
        notes: null,
      });
    });

    it.each([
      ['a bad date', { startDate: '21/12/2026' }],
      ['a string frequency', { frequency: 'ONCE' }],
      ['a missing time', { time: undefined }],
      ['an 81 character name', { name: 'a'.repeat(81) }],
      ['1001 character notes', { notes: 'a'.repeat(1001) }],
      ['an unknown field', { color: '#000000' }],
      [
        'the anchor date of a rotation',
        { rotation: { anchorDate: '2026-12-21', memberIds: ['a', 'b'], unit: 'WEEK' } },
      ],
      [
        'the anchor position of a rotation',
        { rotation: { anchorPosition: 0, memberIds: ['a', 'b'], unit: 'WEEK' } },
      ],
      ['an unknown rotation unit', { rotation: { memberIds: ['a', 'b'], unit: 'YEAR' } }],
      [
        'a rotation of 22 members',
        { rotation: { memberIds: Array.from({ length: 22 }, (_, i) => `m${i}`), unit: 'WEEK' } },
      ],
      ['a null rotation (PATCH only)', { rotation: null }],
    ])('SHOULD refuse %s', (_name, patch) => {
      expect(CreateTaskSchema.safeParse({ ...base, ...patch }).success).toBe(false);
    });

    it('SHOULD let 21 members through (the rules answer ROTATION_MEMBERS_COUNT)', () => {
      const memberIds = Array.from({ length: 21 }, (_, i) => `m${i}`);

      expect(
        CreateTaskSchema.safeParse({ ...base, rotation: { memberIds, unit: 'WEEK' } }).success,
      ).toBe(true);
    });
  });

  describe('UpdateTaskSchema', () => {
    const base = {
      ...context,
      clock: { minutes: 600, today: '2026-12-23' },
      loadMemberIds: async () => [],
      taskId: 't-1',
    };

    it('SHOULD accept a partial update AND archived alone', () => {
      expect(UpdateTaskSchema.safeParse({ ...base, name: 'New' }).success).toBe(true);
      expect(UpdateTaskSchema.safeParse({ ...base, archived: false }).success).toBe(true);
      expect(UpdateTaskSchema.safeParse({ ...base, endDate: null }).success).toBe(true);
    });

    it('SHOULD accept a rotation object or null as the only field, AND refuse the anchor', () => {
      const rotation = { memberIds: ['a', 'b'], unit: 'WEEK' };

      expect(UpdateTaskSchema.safeParse({ ...base, rotation }).success).toBe(true);
      expect(UpdateTaskSchema.safeParse({ ...base, rotation: null }).success).toBe(true);
      expect(
        UpdateTaskSchema.safeParse({ ...base, rotation: { ...rotation, anchorDate: '2026-12-21' } })
          .success,
      ).toBe(false);
      expect(UpdateTaskSchema.safeParse({ ...base, archived: true, rotation: null }).success).toBe(
        false,
      );
    });

    it('SHOULD count weight as something to update AND accept expectedAssigneeIds with it', () => {
      expect(UpdateTaskSchema.safeParse({ ...base, weight: 3 }).success).toBe(true);
      expect(
        UpdateTaskSchema.safeParse({ ...base, assigneeIds: ['b'], expectedAssigneeIds: ['a'] })
          .success,
      ).toBe(true);
      expect(UpdateTaskSchema.safeParse({ ...base, expectedAssigneeIds: ['a'] }).success).toBe(
        false,
      );
      expect(UpdateTaskSchema.safeParse({ ...base, extra: 1, name: 'x' }).success).toBe(false);
      expect(UpdateTaskSchema.safeParse({ ...base, archived: true, weight: 3 }).success).toBe(
        false,
      );
    });

    it('SHOULD refuse an empty update AND archived with a field', () => {
      expect(UpdateTaskSchema.safeParse(base).success).toBe(false);
      expect(UpdateTaskSchema.safeParse({ ...base, archived: true, name: 'x' }).success).toBe(
        false,
      );
    });
  });

  it('SHOULD validate the purge AND the assignee removal inputs', () => {
    expect(OwnerPurgeSchema.safeParse({ owner: 'FAMILY', ownerId: 'f' }).success).toBe(true);
    expect(OwnerPurgeSchema.safeParse({ owner: 'FAMILY', ownerId: '' }).success).toBe(false);
    expect(
      RemoveAssigneesSchema.safeParse({ familyId: 'f', today: '2026-12-23', userId: 'u' }).success,
    ).toBe(true);
    expect(RemoveAssigneesSchema.safeParse({ familyId: 'f', userId: 'u' }).success).toBe(false);
    expect(RemoveAssigneesSchema.safeParse({ familyId: 'f', today: '2026-12-23' }).success).toBe(
      false,
    );
  });
});

import { RoutineErrorCode } from '@routine/domain/enum';

import {
  assertColor,
  assertOrder,
  assertRoomLimit,
  assertRoomName,
  nextPosition,
  planOwnerMove,
  resolveRoomByName,
} from './index';

function room(id: string, name: string) {
  return { color: '#475467', icon: 'home', id, name };
}

describe('RoomRules', () => {
  it('SHOULD trim a room name AND refuse a blank or 41 characters one', () => {
    expect(assertRoomName('  Kitchen ')).toBe('Kitchen');
    expect(assertRoomName('a'.repeat(40))).toHaveLength(40);
    expect(() => assertRoomName('   ')).toThrow('1 to 40');
    expect(() => assertRoomName('a'.repeat(41))).toThrow('1 to 40');
  });

  it('SHOULD accept #RRGGBB only', () => {
    expect(assertColor('#C2410C')).toBe('#C2410C');
    expect(() => assertColor('#FFF')).toThrow('#RRGGBB');
    expect(() => assertColor('red')).toThrow('#RRGGBB');
  });

  it('SHOULD allow the 50th room and refuse the 51st with the limit', () => {
    expect(() => assertRoomLimit(49)).not.toThrow();
    expect(() => assertRoomLimit(50)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.ROOM_LIMIT, details: { limit: '50' } }),
    );
  });

  it.each([
    ['a missing id', ['a', 'b', 'c'], ['a', 'b']],
    ['a duplicated id', ['a', 'b', 'c'], ['a', 'b', 'b']],
    ['a foreign id', ['a', 'b', 'c'], ['a', 'b', 'x']],
    ['an extra id', ['a', 'b'], ['a', 'b', 'c']],
  ])('SHOULD refuse an order with %s', (_name, current, ids) => {
    expect(() => assertOrder(current, ids)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.ROOM_ORDER_INVALID }),
    );
  });

  it('SHOULD accept every room exactly once in any order', () => {
    expect(() => assertOrder(['a', 'b', 'c'], ['c', 'a', 'b'])).not.toThrow();
  });

  it('SHOULD give the next position after the last one', () => {
    expect(nextPosition([])).toBe(0);
    expect(nextPosition([{ position: 0 }, { position: 4 }, { position: 2 }])).toBe(5);
  });

  it('SHOULD resolve a room by name key (case and accents ignored)', () => {
    const rooms = [room('r1', 'Área de serviço'), room('r2', 'Kitchen')];

    expect(resolveRoomByName(rooms, ' area de SERVICO ')?.id).toBe('r1');
    expect(resolveRoomByName(rooms, 'Garage')).toBeUndefined();
  });

  describe('planOwnerMove', () => {
    it('SHOULD reuse the family room that matches by name key, create an unmatched one and skip unused rooms', () => {
      const plan = planOwnerMove({
        familyRooms: [room('f1', 'Cozinha')],
        personalRooms: [room('p1', 'cozinha'), room('p2', 'Office'), room('p3', 'Unused')],
        usedRoomIds: ['p1', 'p2'],
      });

      expect(plan.cleared).toBe(0);
      expect(plan.map.get('p1')).toEqual({ familyRoomId: 'f1' });
      expect(plan.map.get('p2')).toEqual({
        create: { color: '#475467', icon: 'home', name: 'Office' },
      });
      expect(plan.map.has('p3')).toBe(false);
    });

    it('SHOULD create one AND clear one when the family has 49 rooms and two are unmatched', () => {
      const family = Array.from({ length: 49 }, (_value, index) =>
        room(`f${index}`, `Room ${index}`),
      );
      const plan = planOwnerMove({
        familyRooms: family,
        personalRooms: [room('p1', 'Office'), room('p2', 'Studio')],
        usedRoomIds: ['p1', 'p2'],
      });

      expect(plan.cleared).toBe(1);
      expect(plan.map.get('p1')).toMatchObject({ create: { name: 'Office' } });
      expect(plan.map.get('p2')).toEqual({ clear: true });
    });

    it('SHOULD still reuse a match when the family is full', () => {
      const family = Array.from({ length: 50 }, (_value, index) =>
        room(`f${index}`, `Room ${index}`),
      );
      const plan = planOwnerMove({
        familyRooms: family,
        personalRooms: [room('p1', 'room 3')],
        usedRoomIds: ['p1'],
      });

      expect(plan.cleared).toBe(0);
      expect(plan.map.get('p1')).toEqual({ familyRoomId: 'f3' });
    });
  });
});

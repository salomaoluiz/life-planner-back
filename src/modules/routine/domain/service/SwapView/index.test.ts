import { swapRequestFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { RoutineSwapStatus } from '@routine/domain/enum';

import { countIncoming, isIncoming, nobodyLeft } from './index';

const now = new Date('2026-12-24T12:00:00.000Z');

describe('SwapView', () => {
  describe('isIncoming', () => {
    it('SHOULD be true for the target of an OPEN request', () => {
      expect(
        isIncoming(swapRequestFixture({ targetUserId: 'user-2' }), {
          dismissedBy: [],
          now,
          viewerId: 'user-2',
        }),
      ).toBe(true);
    });

    it('SHOULD be false for another member, for the requester AND for a request that is not OPEN or expired', () => {
      const request = swapRequestFixture({ targetUserId: 'user-2' });

      expect(isIncoming(request, { dismissedBy: [], now, viewerId: 'user-3' })).toBe(false);
      expect(isIncoming(request, { dismissedBy: [], now, viewerId: 'user-1' })).toBe(false);
      expect(
        isIncoming(swapRequestFixture({ status: RoutineSwapStatus.REFUSED }), {
          dismissedBy: [],
          now,
          viewerId: 'user-2',
        }),
      ).toBe(false);
      expect(
        isIncoming(swapRequestFixture({ expiresAt: new Date('2026-12-24T12:00:00.000Z') }), {
          dismissedBy: [],
          now,
          viewerId: 'user-2',
        }),
      ).toBe(false);
    });

    it('SHOULD show an open request to every member but the requester until they dismiss it', () => {
      const request = swapRequestFixture({ targetUserId: null });

      expect(isIncoming(request, { dismissedBy: [], now, viewerId: 'user-3' })).toBe(true);
      expect(isIncoming(request, { dismissedBy: ['user-3'], now, viewerId: 'user-3' })).toBe(false);
      expect(isIncoming(request, { dismissedBy: [], now, viewerId: 'user-1' })).toBe(false);
    });
  });

  describe('nobodyLeft', () => {
    const open = swapRequestFixture({ targetUserId: null });
    const memberIds = ['user-1', 'user-2', 'user-3'];

    it('SHOULD be true when every eligible member dismissed the open request', () => {
      expect(nobodyLeft(open, { dismissedBy: ['user-2', 'user-3'], memberIds })).toBe(true);
    });

    it('SHOULD be false while someone eligible has not dismissed it', () => {
      expect(nobodyLeft(open, { dismissedBy: ['user-2'], memberIds })).toBe(false);
    });

    it('SHOULD treat a request without requester as having every member eligible', () => {
      expect(
        nobodyLeft(swapRequestFixture({ requesterId: null, targetUserId: null }), {
          dismissedBy: ['user-1'],
          memberIds: ['user-1'],
        }),
      ).toBe(true);
    });

    it('SHOULD be false for a personal request AND for a request that is not OPEN', () => {
      expect(
        nobodyLeft(swapRequestFixture({ targetUserId: 'user-2' }), {
          dismissedBy: ['user-2'],
          memberIds,
        }),
      ).toBe(false);
      expect(
        nobodyLeft(swapRequestFixture({ status: RoutineSwapStatus.EXPIRED, targetUserId: null }), {
          dismissedBy: ['user-2', 'user-3'],
          memberIds,
        }),
      ).toBe(false);
    });
  });

  describe('countIncoming', () => {
    const base = {
      archivedFamilyIds: new Set<string>(),
      dismissed: new Map<string, string[]>(),
      now,
    };
    const mine = swapRequestFixture({ id: 'r1', targetUserId: 'user-2' });

    it('SHOULD count the open requests the viewer can accept or refuse', () => {
      const open = swapRequestFixture({ id: 'r2', targetUserId: null });

      expect(countIncoming([mine, open], { ...base, viewerId: 'user-2' })).toBe(2);
    });

    it('SHOULD leave out an archived family, a dismissed request, an expired one AND the own request', () => {
      const open = swapRequestFixture({ id: 'r2', targetUserId: null });
      const expired = swapRequestFixture({
        expiresAt: new Date('2026-12-24T12:00:00.000Z'),
        id: 'r3',
        targetUserId: 'user-2',
      });

      expect(
        countIncoming([mine], {
          ...base,
          archivedFamilyIds: new Set([mine.familyId]),
          viewerId: 'user-2',
        }),
      ).toBe(0);
      expect(
        countIncoming([open], {
          ...base,
          dismissed: new Map([['r2', ['user-2']]]),
          viewerId: 'user-2',
        }),
      ).toBe(0);
      expect(countIncoming([expired], { ...base, viewerId: 'user-2' })).toBe(0);
      expect(countIncoming([mine, open], { ...base, viewerId: 'user-1' })).toBe(0);
    });
  });
});

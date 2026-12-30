import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  OccurrenceStateValue,
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

import {
  assertDirectChange,
  assertRequestable,
  DirectChangeInput,
  eligibleRecipients,
  normalizeMessage,
  RequestCheckInput,
} from './index';

const TODAY = '2026-12-23';

function direct(overrides: Partial<DirectChangeInput> = {}): DirectChangeInput {
  const { openRequestOnOccurrence, owner, requesterId, ...rest } = request();

  void openRequestOnOccurrence;
  void owner;
  void requesterId;

  return { ...rest, ...overrides };
}
function reasonOf(work: () => void): unknown {
  try {
    work();
  } catch (error) {
    expect(error).toBeInstanceOf(RoutineError);
    expect((error as RoutineError).code).toBe(RoutineErrorCode.SWAP_NOT_ALLOWED);

    return (error as RoutineError).details?.reason;
  }

  return undefined;
}
function request(overrides: Partial<RequestCheckInput> = {}): RequestCheckInput {
  return {
    dueDate: '2026-12-25',
    marked: false,
    openRequestOnOccurrence: false,
    owner: 'user-1',
    requesterId: 'user-1',
    rotation: null,
    routineIsFamily: true,
    state: OccurrenceStateValue.PENDING,
    task: taskFixture({ assigneeIds: ['user-1'] }),
    today: TODAY,
    ...overrides,
  };
}

describe('SwapRules', () => {
  describe('assertRequestable', () => {
    it('SHOULD accept the owner on a pending, unmarked family occurrence', () => {
      expect(reasonOf(() => assertRequestable(request()))).toBeUndefined();
    });

    it.each([
      ['NOT_FAMILY', { routineIsFamily: false }],
      [
        'TIMES_PER_WEEK',
        {
          task: taskFixture({
            assigneeIds: ['user-1'],
            frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
          }),
        },
      ],
      ['ASSIGNMENT_MODE', { task: taskFixture({ assigneeIds: ['user-1', 'user-2'] }) }],
      [
        'ASSIGNMENT_MODE',
        { task: taskFixture({ assignmentMode: RoutineAssignmentMode.ROTATION }) },
      ],
      ['OUT_OF_RANGE', { dueDate: '2026-12-22' }],
      ['OUT_OF_RANGE', { dueDate: '2027-01-07' }],
      ['NOT_OWNER', { owner: 'user-2' }],
      ['NOT_OWNER', { owner: null }],
      ['MARKED', { marked: true, state: OccurrenceStateValue.DONE }],
      ['OVERDUE', { state: OccurrenceStateValue.OVERDUE }],
      ['ALREADY_REQUESTED', { openRequestOnOccurrence: true }],
    ])('SHOULD refuse with %s', (reason, overrides) => {
      expect(reasonOf(() => assertRequestable(request(overrides)))).toBe(reason);
    });

    it('SHOULD accept today and today + 14 AND refuse today + 15', () => {
      expect(reasonOf(() => assertRequestable(request({ dueDate: TODAY })))).toBeUndefined();
      expect(reasonOf(() => assertRequestable(request({ dueDate: '2027-01-06' })))).toBeUndefined();
      expect(reasonOf(() => assertRequestable(request({ dueDate: '2027-01-07' })))).toBe(
        'OUT_OF_RANGE',
      );
    });

    it('SHOULD follow the order when several reasons apply', () => {
      expect(
        reasonOf(() =>
          assertRequestable(
            request({
              dueDate: '2026-12-01',
              marked: true,
              openRequestOnOccurrence: true,
              owner: 'user-2',
              routineIsFamily: false,
              state: OccurrenceStateValue.OVERDUE,
            }),
          ),
        ),
      ).toBe('NOT_FAMILY');
      expect(
        reasonOf(() =>
          assertRequestable(
            request({
              dueDate: '2026-12-01',
              marked: true,
              openRequestOnOccurrence: true,
              owner: 'user-2',
              state: OccurrenceStateValue.OVERDUE,
            }),
          ),
        ),
      ).toBe('OUT_OF_RANGE');
      expect(
        reasonOf(() =>
          assertRequestable(
            request({
              marked: true,
              openRequestOnOccurrence: true,
              owner: 'user-2',
              state: OccurrenceStateValue.OVERDUE,
            }),
          ),
        ),
      ).toBe('NOT_OWNER');
      expect(
        reasonOf(() =>
          assertRequestable(
            request({
              marked: true,
              openRequestOnOccurrence: true,
              state: OccurrenceStateValue.OVERDUE,
            }),
          ),
        ),
      ).toBe('MARKED');
      expect(
        reasonOf(() =>
          assertRequestable(
            request({ openRequestOnOccurrence: true, state: OccurrenceStateValue.OVERDUE }),
          ),
        ),
      ).toBe('OVERDUE');
    });
  });

  describe('assertRequestable MISSED', () => {
    it('SHOULD keep OVERDUE as the reason for a missed occurrence', () => {
      expect(
        reasonOf(() => assertRequestable(request({ state: OccurrenceStateValue.MISSED }))),
      ).toBe('OVERDUE');
    });
  });

  describe('assertDirectChange', () => {
    it('SHOULD accept yesterday, today - 7 AND an overdue date', () => {
      expect(
        reasonOf(() =>
          assertDirectChange(
            direct({ dueDate: '2026-12-22', state: OccurrenceStateValue.OVERDUE }),
          ),
        ),
      ).toBeUndefined();
      expect(reasonOf(() => assertDirectChange(direct({ dueDate: '2026-12-16' })))).toBeUndefined();
    });

    it.each([
      ['OUT_OF_RANGE', { dueDate: '2026-12-15' }],
      ['OUT_OF_RANGE', { dueDate: '2027-01-07' }],
      ['MARKED', { marked: true }],
      ['NOT_FAMILY', { routineIsFamily: false }],
      ['ASSIGNMENT_MODE', { task: taskFixture({ assigneeIds: [] }) }],
    ])('SHOULD refuse with %s', (reason, overrides) => {
      expect(reasonOf(() => assertDirectChange(direct(overrides)))).toBe(reason);
    });

    it('SHOULD refuse a MISSED occurrence with MISSED', () => {
      expect(
        reasonOf(() =>
          assertDirectChange(direct({ dueDate: '2026-12-22', state: OccurrenceStateValue.MISSED })),
        ),
      ).toBe('MISSED');
    });

    it('SHOULD NOT check the owner nor an open request', () => {
      expect(reasonOf(() => assertDirectChange(direct()))).toBeUndefined();
    });
  });

  describe('normalizeMessage', () => {
    it('SHOULD trim, map empty to null AND refuse more than 200 characters', () => {
      expect(normalizeMessage('  hello  ')).toBe('hello');
      expect(normalizeMessage('   ')).toBeNull();
      expect(normalizeMessage(undefined)).toBeNull();
      expect(normalizeMessage('a'.repeat(200))).toHaveLength(200);
      expect(() => normalizeMessage('a'.repeat(201))).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.MESSAGE_TOO_LONG }),
      );
    });
  });

  describe('eligibleRecipients', () => {
    const memberIds = ['a', 'b', 'c'];

    it('SHOULD return everyone but the requester for an open request', () => {
      expect(eligibleRecipients({ memberIds, requesterId: 'a', targetUserId: null })).toEqual([
        'b',
        'c',
      ]);
    });

    it('SHOULD return the target only AND nobody for a target outside the family or the requester', () => {
      expect(eligibleRecipients({ memberIds, requesterId: 'a', targetUserId: 'c' })).toEqual(['c']);
      expect(eligibleRecipients({ memberIds, requesterId: 'a', targetUserId: 'z' })).toEqual([]);
      expect(eligibleRecipients({ memberIds, requesterId: 'a', targetUserId: 'a' })).toEqual([]);
    });
  });
});

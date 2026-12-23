import { RoutineErrorCode } from '@routine/domain/enum';

import { parseTaskTimeOfDay } from './index';

describe('parseTaskTimeOfDay', () => {
  it('SHOULD accept the three shapes', () => {
    expect(parseTaskTimeOfDay({ kind: 'EXACT', time: '00:00' })).toEqual({
      kind: 'EXACT',
      time: '00:00',
    });
    expect(parseTaskTimeOfDay({ kind: 'EXACT', time: '23:59' })).toBeDefined();
    expect(parseTaskTimeOfDay({ kind: 'PERIOD', period: 'EVENING' })).toEqual({
      kind: 'PERIOD',
      period: 'EVENING',
    });
    expect(parseTaskTimeOfDay({ kind: 'ANY' })).toEqual({ kind: 'ANY' });
  });

  it.each([
    ['a string', 'ANY'],
    ['an unknown kind', { kind: 'X' }],
    ['EXACT without time', { kind: 'EXACT' }],
    ['24:00', { kind: 'EXACT', time: '24:00' }],
    ['8:00', { kind: 'EXACT', time: '8:00' }],
    ['EXACT with a period', { kind: 'EXACT', period: 'MORNING', time: '08:00' }],
    ['PERIOD without period', { kind: 'PERIOD' }],
    ['PERIOD with an unknown period', { kind: 'PERIOD', period: 'NIGHT' }],
    ['ANY with a time', { kind: 'ANY', time: '08:00' }],
  ])('SHOULD refuse %s with TIME_INVALID', (_name, raw) => {
    expect(() => parseTaskTimeOfDay(raw)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.TIME_INVALID }),
    );
  });
});

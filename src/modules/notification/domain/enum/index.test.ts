import { NOTIFICATION_TYPE_GROUPS, NOTIFICATION_TYPES } from './index';

describe('notification enums', () => {
  it('SHOULD list the six routine types in group order, ROUTINE_POINTS right after ROUTINE_SWAP', () => {
    expect(NOTIFICATION_TYPE_GROUPS.ROUTINE).toEqual([
      'ROUTINE_SWAP',
      'ROUTINE_POINTS',
      'ROUTINE_REMINDER',
      'ROUTINE_DAY',
      'ROUTINE_ALERT',
      'ROUTINE_REPORT',
    ]);
    expect(NOTIFICATION_TYPES.slice(-6)).toEqual([...NOTIFICATION_TYPE_GROUPS.ROUTINE]);
  });
});

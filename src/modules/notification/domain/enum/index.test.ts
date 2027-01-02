import { NOTIFICATION_TYPE_GROUPS, NOTIFICATION_TYPES } from './index';

describe('notification enums', () => {
  it('SHOULD list the seven routine types in group order, ROUTINE_COMMENT right after ROUTINE_POINTS', () => {
    expect(NOTIFICATION_TYPE_GROUPS.ROUTINE).toEqual([
      'ROUTINE_SWAP',
      'ROUTINE_POINTS',
      'ROUTINE_COMMENT',
      'ROUTINE_REMINDER',
      'ROUTINE_DAY',
      'ROUTINE_ALERT',
      'ROUTINE_REPORT',
    ]);
    expect(NOTIFICATION_TYPES.slice(-7)).toEqual([...NOTIFICATION_TYPE_GROUPS.ROUTINE]);
  });
});

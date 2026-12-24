import { NOTIFICATION_TYPE_GROUPS, NOTIFICATION_TYPES } from './index';

describe('notification enums', () => {
  it('SHOULD list the four routine types in group order after ROUTINE_SWAP', () => {
    expect(NOTIFICATION_TYPE_GROUPS.ROUTINE).toEqual([
      'ROUTINE_SWAP',
      'ROUTINE_REMINDER',
      'ROUTINE_DAY',
      'ROUTINE_ALERT',
    ]);
    expect(NOTIFICATION_TYPES.slice(-4)).toEqual([...NOTIFICATION_TYPE_GROUPS.ROUTINE]);
  });
});

import { CommentPushGroup } from './index';

function at(minutes: number): Date {
  return new Date(Date.UTC(2026, 11, 23, 12, minutes));
}

describe('CommentPushGroup', () => {
  it('SHOULD create right away when nothing was pushed or the last push is older than 5 minutes', () => {
    expect(
      CommentPushGroup.plan({
        lastPushAt: null,
        mentioned: false,
        now: at(0),
        pendingGroup: null,
        quietNotBefore: at(0),
      }),
    ).toEqual({ action: 'CREATE', pushAt: at(0) });
    expect(
      CommentPushGroup.plan({
        lastPushAt: at(0),
        mentioned: false,
        now: at(6),
        pendingGroup: null,
        quietNotBefore: at(6),
      }),
    ).toEqual({ action: 'CREATE', pushAt: at(6) });
  });

  it('SHOULD create one pending notice at the end of the window, then fold the next ones into it', () => {
    const second = CommentPushGroup.plan({
      lastPushAt: at(0),
      mentioned: false,
      now: at(1),
      pendingGroup: null,
      quietNotBefore: at(1),
    });

    expect(second).toEqual({ action: 'CREATE', pushAt: at(5) });

    const third = CommentPushGroup.plan({
      lastPushAt: at(5),
      mentioned: false,
      now: at(2),
      pendingGroup: { count: 1, mentioned: false, pushAt: at(5) },
      quietNotBefore: at(2),
    });

    expect(third).toEqual({ action: 'FOLD', count: 2, mentioned: false });
  });

  it('SHOULD switch the folded group to mentioned when a folded comment mentions the recipient', () => {
    expect(
      CommentPushGroup.plan({
        lastPushAt: at(0),
        mentioned: true,
        now: at(3),
        pendingGroup: { count: 2, mentioned: false, pushAt: at(5) },
        quietNotBefore: at(3),
      }),
    ).toEqual({ action: 'FOLD', count: 3, mentioned: true });
  });

  it('SHOULD defer to the end of quiet hours', () => {
    expect(
      CommentPushGroup.plan({
        lastPushAt: at(0),
        mentioned: false,
        now: at(1),
        pendingGroup: null,
        quietNotBefore: at(120),
      }),
    ).toEqual({ action: 'CREATE', pushAt: at(120) });
  });

  it('SHOULD build the window key', () => {
    expect(CommentPushGroup.windowKey('t1', '2026-12-23', 'u1', at(0))).toBe(
      'ROUTINE_COMMENT:t1:2026-12-23:u1:2026-12-23T12:00:00.000Z',
    );
  });
});

import { nextBudgetNotice } from './index';

describe('nextBudgetNotice', () => {
  it('SHOULD notify WARNING then OVER as the state rises', () => {
    expect(nextBudgetNotice(null, 'WARNING')).toEqual({ notify: 'WARNING', store: 'WARNING' });
    expect(nextBudgetNotice('WARNING', 'OVER')).toEqual({ notify: 'OVER', store: 'OVER' });
  });

  it('SHOULD send only OVER when it jumps from OK', () => {
    expect(nextBudgetNotice('OK', 'OVER')).toEqual({ notify: 'OVER', store: 'OVER' });
  });

  it('SHOULD not notify twice for the same state', () => {
    expect(nextBudgetNotice('WARNING', 'WARNING')).toEqual({ notify: null, store: null });
  });

  it('SHOULD reset to OK when the state goes back, so a later crossing notifies again', () => {
    expect(nextBudgetNotice('OVER', 'OK')).toEqual({ notify: null, store: 'OK' });
    expect(nextBudgetNotice('OVER', 'NONE')).toEqual({ notify: null, store: 'OK' });
    expect(nextBudgetNotice('OK', 'WARNING')).toEqual({ notify: 'WARNING', store: 'WARNING' });
  });

  it('SHOULD follow a drop from OVER to WARNING without notifying', () => {
    expect(nextBudgetNotice('OVER', 'WARNING')).toEqual({ notify: null, store: 'WARNING' });
  });

  it('SHOULD store nothing for a trip never notified that stays OK', () => {
    expect(nextBudgetNotice(null, 'OK')).toEqual({ notify: null, store: null });
  });
});

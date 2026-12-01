import { isQuotaOpen, quotaState } from './index';

const base = { limit: 1000, sharePercent: 85 };

describe('isQuotaOpen', () => {
  it('SHOULD stop jobs at the job share AND let users go on', () => {
    expect(isQuotaOpen({ ...base, caller: 'JOB', calls: 849 })).toBe(true);
    expect(isQuotaOpen({ ...base, caller: 'JOB', calls: 850 })).toBe(false);
    expect(isQuotaOpen({ ...base, caller: 'USER', calls: 850 })).toBe(true);
  });

  it('SHOULD stop everyone at the limit', () => {
    expect(isQuotaOpen({ ...base, caller: 'USER', calls: 999 })).toBe(true);
    expect(isQuotaOpen({ ...base, caller: 'USER', calls: 1000 })).toBe(false);
  });

  it('SHOULD always allow WHEN there is no limit', () => {
    expect(isQuotaOpen({ caller: 'JOB', calls: 99999, limit: null, sharePercent: 85 })).toBe(true);
  });
});

describe('quotaState', () => {
  it('SHOULD map calls to OK, RESERVED and EXHAUSTED', () => {
    expect(quotaState({ ...base, calls: 10 })).toBe('OK');
    expect(quotaState({ ...base, calls: 900 })).toBe('RESERVED');
    expect(quotaState({ ...base, calls: 1000 })).toBe('EXHAUSTED');
  });
});

import { cameInOf, capFreeOf, countSource, defaultModeOf, overlapsOf, savedOf } from './index';

describe('defaultModeOf', () => {
  it('SHOULD default a checking account to SINCE_START and the others to WHOLE_BALANCE', () => {
    expect(defaultModeOf('CHECKING')).toBe('SINCE_START');
    expect(defaultModeOf('SAVINGS')).toBe('WHOLE_BALANCE');
    expect(defaultModeOf('BROKERAGE')).toBe('WHOLE_BALANCE');
  });
});

describe('countSource', () => {
  it('SHOULD count the whole paid balance of a WHOLE_BALANCE account', () => {
    expect(countSource({ kind: 'ACCOUNT', mode: 'WHOLE_BALANCE', value: 90000 })).toBe(90000);
  });

  it('SHOULD count only the difference to the baseline for SINCE_START', () => {
    const base = { baseline: 400000, kind: 'ACCOUNT', mode: 'SINCE_START' } as const;

    expect(countSource({ ...base, value: 460000 })).toBe(60000);
    expect(countSource({ ...base, value: 350000 })).toBe(0);
  });

  it('SHOULD count the whole value of an asset and ignore a mode', () => {
    expect(countSource({ baseline: 5000, kind: 'ASSET', mode: 'SINCE_START', value: 950000 })).toBe(
      950000,
    );
  });

  it('SHOULD cap the counted value (AC 5)', () => {
    expect(
      countSource({ cap: 1000000, kind: 'ACCOUNT', mode: 'WHOLE_BALANCE', value: 1200000 }),
    ).toBe(1000000);
  });

  it('SHOULD count a negative value as 0 AND 0 for a missing dollar rate', () => {
    expect(countSource({ kind: 'ACCOUNT', mode: 'WHOLE_BALANCE', value: -3000 })).toBe(0);
    expect(countSource({ kind: 'ASSET', rateMissing: true, value: 5000 })).toBe(0);
  });
});

describe('cameInOf', () => {
  const base = { assetBuyGross: 0, paidInflows: 0, transferInFromOutside: 0 };

  it('SHOULD count every paid inflow of a WHOLE_BALANCE account', () => {
    expect(cameInOf({ ...base, kind: 'ACCOUNT', mode: 'WHOLE_BALANCE', paidInflows: 34000 })).toBe(
      34000,
    );
  });

  it('SHOULD ignore a salary but count a transfer from outside for SINCE_START (AC 4)', () => {
    const input = { ...base, kind: 'ACCOUNT', mode: 'SINCE_START', paidInflows: 600000 } as const;

    expect(cameInOf({ ...input, transferInFromOutside: 0 })).toBe(0);
    expect(cameInOf({ ...input, transferInFromOutside: 20000 })).toBe(20000);
  });

  it('SHOULD count the BUY gross of an asset', () => {
    expect(cameInOf({ ...base, assetBuyGross: 150000, kind: 'ASSET' })).toBe(150000);
  });

  it('SHOULD count only what is still free under the cap', () => {
    expect(
      cameInOf({
        ...base,
        capFreeAtStart: 25000,
        kind: 'ACCOUNT',
        mode: 'WHOLE_BALANCE',
        paidInflows: 40000,
      }),
    ).toBe(25000);
    expect(
      cameInOf({
        ...base,
        capFreeAtStart: 0,
        kind: 'ACCOUNT',
        mode: 'WHOLE_BALANCE',
        paidInflows: 40000,
      }),
    ).toBe(0);
  });
});

describe('capFreeOf', () => {
  it('SHOULD return null without a cap and the free room with one', () => {
    expect(capFreeOf(null, 1000)).toBeNull();
    expect(capFreeOf(1000000, 400000)).toBe(600000);
    expect(capFreeOf(1000000, 1200000)).toBe(0);
  });
});

describe('overlapsOf', () => {
  const subject = { capped: false, id: 'account-1', kind: 'ACCOUNT', useWhole: true } as const;
  const other = {
    capped: false,
    goalId: 'goal-2',
    id: 'account-1',
    kind: 'ACCOUNT',
    name: 'Trip fund',
    useWhole: true,
  } as const;

  it('SHOULD warn WHEN the same account counts whole in another goal (AC 6)', () => {
    expect(overlapsOf(subject, [other])).toEqual([
      { goalId: 'goal-2', name: 'Trip fund', sourceId: 'account-1', sourceKind: 'ACCOUNT' },
    ]);
  });

  it('SHOULD name a trip goal by its trip id', () => {
    expect(overlapsOf(subject, [{ ...other, goalId: undefined, tripId: 'trip-1' }])).toEqual([
      { name: 'Trip fund', sourceId: 'account-1', sourceKind: 'ACCOUNT', tripId: 'trip-1' },
    ]);
  });

  it('SHOULD not warn WHEN the source has a cap, counts new money only or nothing else uses it', () => {
    expect(overlapsOf({ ...subject, capped: true }, [other])).toEqual([]);
    expect(overlapsOf({ ...subject, useWhole: false }, [other])).toEqual([]);
    expect(overlapsOf(subject, [{ ...other, id: 'account-9' }])).toEqual([]);
    expect(overlapsOf(subject, [{ ...other, kind: 'ASSET' }])).toEqual([]);
  });
});

describe('savedOf', () => {
  it('SHOULD sum the counted values', () => {
    expect(savedOf([90000, 0, 10000])).toBe(100000);
    expect(savedOf([])).toBe(0);
  });
});

import { InvestmentAssetClass } from '@investment/domain/enum';

import { buildAllocationView } from './index';

function asset(
  id: string,
  assetClass: InvestmentAssetClass,
  valueCents: number,
  score: null | number,
) {
  return {
    assetClass,
    assetId: id,
    currency: 'BRL',
    name: id,
    score,
    ticker: id,
    valueCents,
  };
}

describe('buildAllocationView', () => {
  const targets = [
    { assetClass: InvestmentAssetClass.BR_REIT, targetBp: 3000 },
    { assetClass: InvestmentAssetClass.BR_STOCK, targetBp: 7000 },
  ];

  it('SHOULD list the 5 classes in enum order with value, current, gap AND status', () => {
    const view = buildAllocationView({
      assets: [
        asset('A', InvestmentAssetClass.BR_REIT, 200_000, null),
        asset('B', InvestmentAssetClass.BR_STOCK, 800_000, null),
        asset('C', InvestmentAssetClass.PRIVATE, 50_000, null),
      ],
      targets,
    });

    expect(view.referenceTotalCents).toBe(1_000_000);
    expect(view.outsideCents).toBe(50_000);
    expect(view.classes.map((item) => item.assetClass)).toEqual([
      'BR_STOCK',
      'BR_REIT',
      'FOREIGN_STOCK',
      'FIXED_INCOME',
      'PRIVATE',
    ]);
    expect(view.classes[0]).toEqual({
      assetClass: 'BR_STOCK',
      currentBp: 8000,
      gapCents: -100_000,
      maxAssetInClassBp: null,
      status: 'ABOVE',
      targetBp: 7000,
      valueCents: 800_000,
    });
    expect(view.classes[1]).toMatchObject({ gapCents: 100_000, status: 'BELOW' });
    expect(view.classes[4]).toEqual({
      assetClass: 'PRIVATE',
      currentBp: null,
      gapCents: null,
      maxAssetInClassBp: null,
      status: 'NO_TARGET',
      targetBp: null,
      valueCents: 50_000,
    });
  });

  it('SHOULD be ON_TARGET inside 1 p.p.', () => {
    const view = buildAllocationView({
      assets: [
        asset('A', InvestmentAssetClass.BR_REIT, 305_000, null),
        asset('B', InvestmentAssetClass.BR_STOCK, 695_000, null),
      ],
      targets,
    });

    expect(view.classes[0]?.status).toBe('ON_TARGET');
    expect(view.classes[1]?.status).toBe('ON_TARGET');
  });

  it('SHOULD weigh assets by score (no score = 50, 0 = never)', () => {
    const view = buildAllocationView({
      assets: [
        asset('A', InvestmentAssetClass.BR_REIT, 100_000, 90),
        asset('B', InvestmentAssetClass.BR_REIT, 100_000, null),
        asset('C', InvestmentAssetClass.BR_REIT, 100_000, 0),
      ],
      targets: [{ assetClass: InvestmentAssetClass.BR_REIT, targetBp: 10_000 }],
    });

    expect(view.assets.map((item) => [item.effectiveScore, item.idealInClassBp])).toEqual([
      [90, 6429],
      [50, 3571],
      [0, 0],
    ]);
    expect(view.assets[0]?.currentInClassBp).toBe(3333);
  });

  it('SHOULD give zeros without targets or assets', () => {
    const view = buildAllocationView({ assets: [], targets: [] });

    expect(view.referenceTotalCents).toBe(0);
    expect(view.classes.every((item) => item.status === 'NO_TARGET')).toBe(true);
    expect(buildAllocationView({ assets: [], targets }).classes[0]).toMatchObject({
      currentBp: 0,
      gapCents: 0,
      status: 'ON_TARGET',
    });
  });
});

describe('class limits (spec 170)', () => {
  it('SHOULD carry the per-class asset limit AND null without a target or a limit', () => {
    const view = buildAllocationView({
      assets: [],
      targets: [
        { assetClass: InvestmentAssetClass.BR_REIT, maxAssetInClassBp: 2000, targetBp: 3000 },
        { assetClass: InvestmentAssetClass.BR_STOCK, targetBp: 7000 },
      ],
    });

    function limit(assetClass: InvestmentAssetClass) {
      return view.classes.find((item) => item.assetClass === assetClass)?.maxAssetInClassBp;
    }

    expect(limit(InvestmentAssetClass.BR_REIT)).toBe(2000);
    expect(limit(InvestmentAssetClass.BR_STOCK)).toBeNull();
    expect(limit(InvestmentAssetClass.PRIVATE)).toBeNull();
  });
});

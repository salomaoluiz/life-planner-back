import { InvestmentAssetClass as C } from '@investment/domain/enum';

import { planContribution, PlannerAsset } from './index';

function asset(id: string, assetClass: C, valueCents: number, score: null | number): PlannerAsset {
  return {
    assetClass,
    assetId: id,
    name: id,
    score,
    ticker: id,
    valueCents,
  };
}
const R = 100;
// Spec 139 acceptance fixture: R$ 120.000 with target, FII 24% vs 30%, foreign 18% vs 20%.
function fixture(overrides: Partial<Parameters<typeof planContribution>[0]> = {}) {
  return {
    amountCents: 10_000 * R,
    assets: [
      asset('XPLG11', C.BR_REIT, 9_000 * R, 90),
      asset('HGLG11', C.BR_REIT, 9_000 * R, 80),
      asset('MXRF11', C.BR_REIT, 6_000 * R, 50),
      asset('KNRI11', C.BR_REIT, 4_800 * R, 0),
      asset('VOO', C.FOREIGN_STOCK, 14_000 * R, 90),
      asset('QQQ', C.FOREIGN_STOCK, 7_600 * R, 60),
      asset('ITSA4', C.BR_STOCK, 45_500 * R, null),
      asset('CDB', C.FIXED_INCOME, 24_100 * R, null),
    ],
    maxAssets: 2,
    minBlockCents: 500 * R,
    targets: [
      { assetClass: C.BR_STOCK, targetBp: 3500 },
      { assetClass: C.BR_REIT, targetBp: 3000 },
      { assetClass: C.FOREIGN_STOCK, targetBp: 2000 },
      { assetClass: C.FIXED_INCOME, targetBp: 1500 },
    ],
    ...overrides,
  };
}

describe('planContribution', () => {
  it('SHOULD recommend R$ 7.000 in XPLG11 AND R$ 3.000 in QQQ for R$ 10.000', () => {
    const plan = planContribution(fixture());

    expect(plan.blocks.map((block) => [block.assetId, block.amountCents])).toEqual([
      ['XPLG11', 7_000 * R],
      ['QQQ', 3_000 * R],
    ]);
    expect(plan.blocks[0]).toMatchObject({
      kind: 'ASSET',
      reason: { classCurrentBp: 2400, classTargetBp: 3000 },
      score: 90,
    });
    expect(plan.after.find((row) => row.assetClass === C.BR_REIT)?.afterBp).toBe(2754);
    expect(plan.after.find((row) => row.assetClass === C.FOREIGN_STOCK)?.afterBp).toBe(1892);
    expect(plan.notices).toEqual([]);
  });

  it('SHOULD put everything in one block with N = 1', () => {
    const plan = planContribution(fixture({ maxAssets: 1 }));

    expect(plan.blocks.map((block) => [block.assetId, block.amountCents])).toEqual([
      ['XPLG11', 10_000 * R],
    ]);
  });

  it('SHOULD give one block with the whole amount when it is below the minimum', () => {
    const plan = planContribution(fixture({ amountCents: 300 * R }));

    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0]?.amountCents).toBe(300 * R);
  });

  it('SHOULD never exceed N blocks, never go below M AND always sum to the amount', () => {
    for (const maxAssets of [1, 2, 3]) {
      for (const amountCents of [90_000, 123_456, 2_000_000, 10_000_000]) {
        const plan = planContribution(fixture({ amountCents, maxAssets }));
        const sum = plan.blocks.reduce((total, block) => total + block.amountCents, 0);

        expect(plan.blocks.length).toBeLessThanOrEqual(maxAssets);
        expect(sum).toBe(amountCents);
        if (plan.blocks.length > 1) {
          expect(plan.blocks.every((block) => block.amountCents >= 500 * R)).toBe(true);
        }
      }
    }
  });

  it('SHOULD never recommend a score 0 asset AND skip a class where all are 0', () => {
    const plan = planContribution(
      fixture({
        assets: [asset('KNRI11', C.BR_REIT, 100 * R, 0), asset('VOO', C.FOREIGN_STOCK, 100 * R, 3)],
        targets: [
          { assetClass: C.BR_REIT, targetBp: 5000 },
          { assetClass: C.FOREIGN_STOCK, targetBp: 5000 },
        ],
      }),
    );

    expect(plan.blocks.map((block) => block.assetId)).toEqual(['VOO']);
    expect(plan.notices).toEqual([{ assetClass: C.BR_REIT, code: 'CLASS_WITHOUT_ELIGIBLE_ASSET' }]);
  });

  it('SHOULD recommend a class block for fixed income', () => {
    const plan = planContribution(
      fixture({
        assets: [
          asset('CDB', C.FIXED_INCOME, 0, null),
          asset('ITSA4', C.BR_STOCK, 100_000 * R, null),
        ],
        targets: [
          { assetClass: C.BR_STOCK, targetBp: 5000 },
          { assetClass: C.FIXED_INCOME, targetBp: 5000 },
        ],
      }),
    );

    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0]).toMatchObject({
      amountCents: 10_000 * R,
      assetClass: C.FIXED_INCOME,
      kind: 'CLASS',
    });
    expect(plan.blocks[0]?.assetId).toBeUndefined();
  });

  it('SHOULD answer NO_ELIGIBLE_TARGET without targets', () => {
    const plan = planContribution(fixture({ targets: [] }));

    expect(plan.blocks).toEqual([]);
    expect(plan.notices).toContainEqual({ code: 'NO_ELIGIBLE_TARGET' });
  });

  it('SHOULD break class ties by target then enum order', () => {
    const plan = planContribution({
      amountCents: 1_000 * R,
      assets: [],
      maxAssets: 1,
      minBlockCents: 0,
      targets: [
        { assetClass: C.PRIVATE, targetBp: 5000 },
        { assetClass: C.FIXED_INCOME, targetBp: 5000 },
      ],
    });

    expect(plan.blocks[0]?.assetClass).toBe(C.FIXED_INCOME);
  });
});

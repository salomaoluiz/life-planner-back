import { AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import {
  isAllowedForClass,
  isDefaultForClass,
  nameKey,
  normalizeClasses,
  normalizeName,
  normalizeQuestions,
  normalizeWeight,
  uniqueName,
} from '@investment/domain/service/AnalysisGroupRules';

describe('AnalysisGroupRules', () => {
  it('normalizes names, questions and weights', () => {
    expect(normalizeName('  Brick  ')).toBe('Brick');
    expect(nameKey('  BRICK ')).toBe('brick');
    expect(
      normalizeQuestions([
        { hint: '  ', text: ' Q ' },
        { hint: ' h ', id: 'x', text: 'T' },
      ]),
    ).toEqual([
      { hint: null, id: undefined, text: 'Q' },
      { hint: 'h', id: 'x', text: 'T' },
    ]);
    expect(normalizeWeight(AnalysisGroupKind.ELIMINATORY, 3)).toBeNull();
    expect(normalizeWeight(AnalysisGroupKind.WEIGHTED, 3)).toBe(3);
    expect(normalizeWeight(AnalysisGroupKind.WEIGHTED, undefined)).toBeNull();
  });

  it('keeps one entry per class and checks class and default', () => {
    const classes = normalizeClasses([
      { assetClass: InvestmentAssetClass.BR_STOCK, isDefault: false },
      { assetClass: InvestmentAssetClass.BR_REIT, isDefault: true },
      { assetClass: InvestmentAssetClass.BR_STOCK, isDefault: true },
    ]);

    expect(classes).toEqual([
      { assetClass: 'BR_REIT', isDefault: true },
      { assetClass: 'BR_STOCK', isDefault: true },
    ]);
    expect(isAllowedForClass({ classes }, InvestmentAssetClass.PRIVATE)).toBe(false);
    expect(isAllowedForClass({ classes }, InvestmentAssetClass.BR_REIT)).toBe(true);
    expect(isDefaultForClass({ classes }, InvestmentAssetClass.BR_STOCK)).toBe(true);
    expect(isDefaultForClass({ classes }, InvestmentAssetClass.PRIVATE)).toBe(false);
  });

  it('suffixes a clashing name and numbers further clashes', () => {
    expect(uniqueName('Brick', '(copy)', new Set())).toBe('Brick');
    expect(uniqueName('Brick', '(copy)', new Set(['brick']))).toBe('Brick (copy)');
    expect(uniqueName('Brick', '(cópia)', new Set(['brick', 'brick (cópia)']))).toBe(
      'Brick (cópia) 2',
    );
    expect(
      uniqueName('x'.repeat(80), '(copy)', new Set(['x'.repeat(80)])).length,
    ).toBeLessThanOrEqual(80);
  });
});

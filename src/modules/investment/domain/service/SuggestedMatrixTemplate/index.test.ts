import { AnalysisGroupKind } from '@investment/domain/enum';
import {
  getTemplate,
  MATRIX_LOCALES,
  TEMPLATE_KEYS,
} from '@investment/domain/service/SuggestedMatrixTemplate';

describe('SuggestedMatrixTemplate', () => {
  it('has the seven keyed groups in both locales with the same number of questions', () => {
    expect(TEMPLATE_KEYS).toEqual([
      'BRICK_REITS',
      'PAPER_REITS',
      'REIT_ELIMINATORY',
      'STOCK_FUNDAMENTAL',
      'STOCK_QUALITATIVE',
      'COMPANY_AND_SECTOR',
      'PORTFOLIO_CONCENTRATION',
    ]);

    const [en, pt] = MATRIX_LOCALES.map((locale) => getTemplate(locale));

    expect(en?.map((group) => group.questions.length)).toEqual(
      pt?.map((group) => group.questions.length),
    );
    expect(en?.reduce((sum, group) => sum + group.questions.length, 0)).toBe(44);
  });

  it('weights the groups as the spec says', () => {
    const groups = new Map(getTemplate('en-US').map((group) => [group.key, group]));

    expect(groups.get('STOCK_QUALITATIVE')?.weight).toBe(2);
    expect(groups.get('BRICK_REITS')?.weight).toBe(1);
    expect(groups.get('REIT_ELIMINATORY')).toMatchObject({
      kind: AnalysisGroupKind.ELIMINATORY,
      weight: null,
    });
  });

  it('filters by key and respects the locale', () => {
    const [group] = getTemplate('pt-BR', ['BRICK_REITS']);

    expect(group?.name).toBe('FIIs de tijolo');
    expect(getTemplate('pt-BR', [])).toEqual([]);
  });
});

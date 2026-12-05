import { checkBudget } from './index';

describe('checkBudget', () => {
  it('SHOULD refuse a budget with no line and no Others amount', () => {
    expect(checkBudget({ lines: [], otherAmount: null })).toBe('BUDGET_EMPTY');
  });

  it('SHOULD accept only an Others amount', () => {
    expect(checkBudget({ lines: [], otherAmount: 1000 })).toBeNull();
  });

  it('SHOULD refuse two lines of the same category', () => {
    expect(
      checkBudget({ lines: [{ categoryId: 'a' }, { categoryId: 'a' }], otherAmount: null }),
    ).toBe('DUPLICATE_CATEGORY');
  });

  it('SHOULD accept distinct categories', () => {
    expect(
      checkBudget({ lines: [{ categoryId: 'a' }, { categoryId: 'b' }], otherAmount: null }),
    ).toBeNull();
  });
});

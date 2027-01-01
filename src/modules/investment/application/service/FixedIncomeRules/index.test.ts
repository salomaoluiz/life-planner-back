import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

import {
  assertRatesCoverContributions,
  assertTermsConsistent,
  fixedIncomeConflict,
  fixedIncomeRefusal,
} from '@investment/application/service/FixedIncomeRules';
import {
  InvestmentFixedIncomeLiquidity,
  InvestmentFixedIncomeProduct,
} from '@investment/domain/enum';

const terms = {
  liquidity: InvestmentFixedIncomeLiquidity.AT_MATURITY,
  liquidityDate: null,
  maturityDate: '2026-02-15',
  product: InvestmentFixedIncomeProduct.CDB,
  taxExempt: false,
};

function refusalOf(work: () => void): unknown {
  try {
    work();
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse();
  }

  return undefined;
}

describe('FixedIncomeRules refusals', () => {
  it('builds a 422 with code, message and details', () => {
    const error = fixedIncomeRefusal('RATE_REQUIRED', 'msg', { a: 1 });

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(error.getResponse()).toEqual({
      code: 'RATE_REQUIRED',
      details: { a: 1 },
      message: 'msg',
    });
  });

  it('omits details when none are given', () => {
    const response = fixedIncomeRefusal('RATE_REQUIRED', 'msg').getResponse();

    expect(response).toEqual({ code: 'RATE_REQUIRED', message: 'msg' });
    expect(response).not.toHaveProperty('details');
  });

  it('builds a 409 conflict the same way', () => {
    const error = fixedIncomeConflict('RATE_EXISTS', 'msg', { date: '2026-01-01' });

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toEqual({
      code: 'RATE_EXISTS',
      details: { date: '2026-01-01' },
      message: 'msg',
    });
  });

  it('refuses an empty rate list with RATE_REQUIRED', () => {
    expect(refusalOf(() => assertRatesCoverContributions([], ['2026-01-15']))).toEqual({
      code: 'RATE_REQUIRED',
      message: 'A calculated title needs at least one rate',
    });
  });

  it('refuses a first rate after the earliest contribution', () => {
    expect(
      refusalOf(() => assertRatesCoverContributions(['2026-02-01'], ['2026-03-01', '2026-01-15'])),
    ).toEqual({
      code: 'FIRST_RATE_AFTER_FIRST_CONTRIBUTION',
      details: { firstContribution: '2026-01-15' },
      message: 'The first rate must start on or before the first contribution',
    });
  });

  it('refuses a maturity on or before the first contribution', () => {
    expect(refusalOf(() => assertTermsConsistent(terms, '2026-02-15'))).toEqual({
      code: 'MATURITY_BEFORE_FIRST_CONTRIBUTION',
      details: { firstContribution: '2026-02-15' },
      message: 'The maturity must be after the first contribution',
    });
  });

  it('refuses a grace date out of range with a 422', () => {
    const graceTerms = {
      ...terms,
      liquidity: InvestmentFixedIncomeLiquidity.GRACE_PERIOD,
      liquidityDate: '2026-03-01',
    };

    expect(() => assertTermsConsistent(graceTerms, '2026-01-15')).toThrow(
      UnprocessableEntityException,
    );
    expect(refusalOf(() => assertTermsConsistent(graceTerms, '2026-01-15'))).toEqual({
      code: 'GRACE_DATE_OUT_OF_RANGE',
      details: { firstContribution: '2026-01-15', maturityDate: '2026-02-15' },
      message: 'The grace period date must be between the first contribution and the maturity',
    });
  });

  it('accepts consistent terms', () => {
    expect(() => assertTermsConsistent(terms, '2026-01-15')).not.toThrow();
  });
});

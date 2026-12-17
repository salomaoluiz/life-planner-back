import InvestmentReinvestmentSettingsEntity from './index';
import { mocks, setup } from './index.mocks';

describe('InvestmentReinvestmentSettingsEntity', () => {
  it('SHOULD create an instance of InvestmentReinvestmentSettingsEntity with correct properties', () => {
    const result = setup();

    expect(result).toBeInstanceOf(InvestmentReinvestmentSettingsEntity);
    expect(result).toEqual(mocks.params);
  });

  it('SHOULD default to off WHILE keeping the owner WHEN optional fields are not given', () => {
    const result = setup({
      owner: mocks.params.owner,
      ownerId: mocks.params.ownerId,
      updatedAt: mocks.params.updatedAt,
    });

    expect(result.accountId).toBeNull();
    expect(result.categoryId).toBeNull();
    expect(result.enabled).toBe(false);
  });
});

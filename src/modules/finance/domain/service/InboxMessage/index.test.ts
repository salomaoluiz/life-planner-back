import { mocks, setup } from './index.mocks';

describe('formatInboxMessage', () => {
  it('SHOULD format the pt-BR message with comma decimals', () => {
    expect(setup.formatInboxMessage('pt-BR', 'Padaria', mocks.cents)).toBe(
      'Para lançar: Padaria · R$ 12,34',
    );
  });

  it('SHOULD format the en-US message with dot decimals', () => {
    expect(setup.formatInboxMessage('en-US', mocks.description, mocks.cents)).toBe(
      'To record: Bakery · R$ 12.34',
    );
  });

  it('SHOULD group thousands and keep two decimals', () => {
    expect(setup.formatInboxMessage('pt-BR', 'Mercado', 123456)).toBe(
      'Para lançar: Mercado · R$ 1.234,56',
    );
    expect(setup.formatInboxMessage('en-US', 'Market', 123456)).toBe(
      'To record: Market · R$ 1,234.56',
    );
    expect(setup.formatInboxMessage('pt-BR', 'Pão', 50)).toBe('Para lançar: Pão · R$ 0,50');
    expect(setup.formatInboxMessage('en-US', 'Bread', 1000000000)).toBe(
      'To record: Bread · R$ 10,000,000.00',
    );
  });
});

import { amortizationDescription, installmentDescription, localeOfDescription } from './index';

it('SHOULD describe the installment in both languages', () => {
  expect(installmentDescription('Carro', 3, 25, 'pt-BR')).toBe('Carro · parcela 3 de 25');
  expect(installmentDescription('Car', 3, 25, 'en-US')).toBe('Car · installment 3 of 25');
});

it('SHOULD describe the amortization in both languages', () => {
  expect(amortizationDescription('Carro', 'pt-BR')).toBe('Carro · amortização');
  expect(amortizationDescription('Car', 'en-US')).toBe('Car · amortization');
});

it('SHOULD read the language back from a description', () => {
  expect(localeOfDescription('Car · installment 3 of 25')).toBe('en-US');
  expect(localeOfDescription('Carro · parcela 3 de 25')).toBe('pt-BR');
});

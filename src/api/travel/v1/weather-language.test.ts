import { weatherLanguageOf } from './weather-language';

describe('weatherLanguageOf', () => {
  it.each([
    ['pt-BR,pt;q=0.9', 'pt'],
    ['PT', 'pt'],
    ['en-US', 'en'],
    ['es', 'en'],
    [undefined, 'en'],
    ['', 'en'],
  ])('SHOULD read %s as %s', (header, expected) => {
    expect(weatherLanguageOf(header)).toBe(expected);
  });
});

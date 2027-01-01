import { isUserLanguage, USER_LANGUAGES } from './index';

describe('USER_LANGUAGES', () => {
  it('SHOULD list exactly the two supported languages', () => {
    expect(USER_LANGUAGES).toEqual(['en-US', 'pt-BR']);
  });
});

describe('isUserLanguage', () => {
  it.each(['en-US', 'pt-BR'])('SHOULD accept %s', (value) => {
    expect(isUserLanguage(value)).toBe(true);
  });

  it.each(['fr-FR', 'pt', '', null, undefined, 1])('SHOULD reject %p', (value) => {
    expect(isUserLanguage(value)).toBe(false);
  });
});

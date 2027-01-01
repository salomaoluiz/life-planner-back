// Fix 14: the languages the app speaks. Same values as the CHECK of `User.language` and the API.
export const USER_LANGUAGES = ['en-US', 'pt-BR'] as const;

export type UserLanguage = (typeof USER_LANGUAGES)[number];

export function isUserLanguage(value: unknown): value is UserLanguage {
  return USER_LANGUAGES.some((language) => language === value);
}

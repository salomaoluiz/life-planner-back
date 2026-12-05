// Subset of finance's SUPPORTED_CURRENCIES (spec 040; spec 145 keeps this list as is); a test pins it. Modules don't import each other.
export const SUPPORTED_CURRENCIES = ['BRL', 'USD', 'EUR'] as const;

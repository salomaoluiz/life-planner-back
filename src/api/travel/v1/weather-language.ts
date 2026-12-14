// Spec 158: the geocoding language follows the Accept-Language of the request (pt by prefix, else en).
export function weatherLanguageOf(header?: string): 'en' | 'pt' {
  return header?.trim().toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

import { SetMetadata } from '@nestjs/common';

// Spec 165 FR 20: marks a route as reachable only by a scoped API token with this scope. Shared infra uses a string
// union so it does not import any module enum.
export const TOKEN_SCOPE_KEY = 'tokenScope';
export type TokenScopeValue = 'FINANCE_INBOX_CREATE';

export function TokenScope(scope: TokenScopeValue) {
  return SetMetadata(TOKEN_SCOPE_KEY, scope);
}

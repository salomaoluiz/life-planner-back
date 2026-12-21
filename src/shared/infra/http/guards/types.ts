import { TokenScopeValue } from '@shared/infra/http/decorators/TokenScope';

// Injection token for "does the token's user still exist?". Bound in the API layer (the user module lives outside shared).
export const USER_EXISTS_CHECK = 'USER_EXISTS_CHECK';

export interface IUserExistsCheck {
  execute(userId: string): Promise<boolean>;
}

// Injection token for the scoped API token branch of JwtAuthGuard (spec 165 FR 20). Bound in ApiTokenAPIModule.
export const API_TOKEN_AUTH = 'API_TOKEN_AUTH';

export interface ApiTokenAuthContext {
  defaultAccountId?: null | string;
  defaultCreditCardId?: null | string;
  id: string;
  owner: 'FAMILY' | 'USER';
  ownerId: string;
  scope: TokenScopeValue;
  userId: string;
}
export interface IApiTokenAuth {
  // Authenticates `lpt_...` and checks the token user still exists and can reach the token owner. Throws 401 for a
  // token problem and 403 when the owner is no longer readable; failures looking up data surface as server errors.
  authenticate(token: string): Promise<ApiTokenAuthContext>;
}

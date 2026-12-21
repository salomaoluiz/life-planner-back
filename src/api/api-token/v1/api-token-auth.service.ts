import { ForbiddenException, Injectable } from '@nestjs/common';

import { AuthenticateApiTokenUseCase } from '@api-token/application/use-case/AuthenticateApiTokenUseCase';
import { ApiTokenScope } from '@api-token/domain/enum';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TokenScopeValue } from '@shared/infra/http/decorators/TokenScope';
import { ApiTokenAuthContext, IApiTokenAuth } from '@shared/infra/http/guards/types';

function toOwnerType(owner: OwnerType): 'FAMILY' | 'USER' {
  switch (owner) {
    case OwnerType.FAMILY:
      return 'FAMILY';
    case OwnerType.USER:
      return 'USER';
  }
}
function toTokenScopeValue(scope: ApiTokenScope): TokenScopeValue {
  switch (scope) {
    case ApiTokenScope.FINANCE_INBOX_CREATE:
      return 'FINANCE_INBOX_CREATE';
  }
}

// Spec 165 FR 20: authenticates `lpt_...` for the JwtAuthGuard (through API_TOKEN_AUTH). A token whose target owner is
// no longer readable (the user left the family) is refused with 403, never 401; token problems are 401 inside the use
// case. The use case already checked that the token's user still exists.
@Injectable()
export class ApiTokenAuthService implements IApiTokenAuth {
  constructor(
    private readonly authenticateApiTokenUseCase: AuthenticateApiTokenUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async authenticate(token: string): Promise<ApiTokenAuthContext> {
    const claims = await this.authenticateApiTokenUseCase.execute({ token });

    if (claims.owner === OwnerType.USER) {
      if (claims.ownerId !== claims.userId) {
        throw new ForbiddenException();
      }
    } else {
      const families = await this.getUserFamilyAccessUseCase.execute(claims.userId);
      const hasAccess = families.some((family) => family.familyId === claims.ownerId);

      if (!hasAccess) {
        throw new ForbiddenException();
      }
    }

    return {
      defaultAccountId: claims.defaultAccountId,
      defaultCreditCardId: claims.defaultCreditCardId,
      id: claims.id,
      owner: toOwnerType(claims.owner),
      ownerId: claims.ownerId,
      scope: toTokenScopeValue(claims.scope),
      userId: claims.userId,
    };
  }
}

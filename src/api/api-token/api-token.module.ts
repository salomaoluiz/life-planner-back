import { Global, Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { ApiTokenModule } from '@api-token/api-token.module';
import { ApiTokenAuthService } from '@api/api-token/v1/api-token-auth.service';
import { ApiTokenController } from '@api/api-token/v1/api-token.controller';
import { ApiTokenService } from '@api/api-token/v1/api-token.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { API_TOKEN_AUTH } from '@shared/infra/http/guards/types';
import { UserModule } from '@user/user.module';

// Global so the APP_GUARD in SharedModule (which must not import this module) can inject API_TOKEN_AUTH, like
// UserExistsCheckModule does for USER_EXISTS_CHECK.
@Global()
@Module({
  controllers: [ApiTokenController],
  exports: [API_TOKEN_AUTH],
  imports: [ActivityModule, ApiTokenModule, FamilyModule, FinanceModule, UserModule],
  providers: [
    ApiTokenAuthService,
    ApiTokenService,
    { provide: API_TOKEN_AUTH, useExisting: ApiTokenAuthService },
  ],
})
export class ApiTokenAPIModule {}

import { Module } from '@nestjs/common';

import { AuthenticateApiTokenUseCase } from '@api-token/application/use-case/AuthenticateApiTokenUseCase';
import { CreateApiTokenUseCase } from '@api-token/application/use-case/CreateApiTokenUseCase';
import { DeleteApiTokensByOwnerUseCase } from '@api-token/application/use-case/DeleteApiTokensByOwnerUseCase';
import { ListApiTokensUseCase } from '@api-token/application/use-case/ListApiTokensUseCase';
import { RevokeApiTokenUseCase } from '@api-token/application/use-case/RevokeApiTokenUseCase';
import { UpdateApiTokenUseCase } from '@api-token/application/use-case/UpdateApiTokenUseCase';
import { ApiTokenDatasource } from '@api-token/data/datasource/ApiTokenDatasource';
import { ApiTokenRepository } from '@api-token/data/repository/ApiTokenRepository';

const useCases = [
  AuthenticateApiTokenUseCase,
  CreateApiTokenUseCase,
  DeleteApiTokensByOwnerUseCase,
  ListApiTokensUseCase,
  RevokeApiTokenUseCase,
  UpdateApiTokenUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...useCases,
    { provide: 'IApiTokenRepository', useClass: ApiTokenRepository },
    { provide: 'IApiTokenDatasource', useClass: ApiTokenDatasource },
  ],
})
export class ApiTokenModule {}

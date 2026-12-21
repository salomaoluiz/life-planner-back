import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromResponse } from '@api/activity/descriptors';
import { ApiTokenService } from '@api/api-token/v1/api-token.service';
import {
  ApiTokenCreatedOutput,
  ApiTokenItemOutput,
  ApiTokenListOutput,
  CreateApiTokenApiSchema,
  CreateApiTokenBody,
  UpdateApiTokenApiSchema,
  UpdateApiTokenBody,
} from '@api/api-token/v1/dto/api-token.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 22-23: token management (JWT only; the routes never accept an API token: no @TokenScope). Creating and
// revoking record API_TOKEN activity entries; the token value only appears once, in the POST response, and the
// snapshots never include it or its hash.
@ApiBearerAuth('JWT')
@Controller({
  path: 'api-tokens',
  version: '1',
})
export class ApiTokenController {
  constructor(private readonly apiTokenService: ApiTokenService) {}

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.API_TOKEN,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: ApiTokenCreatedOutput })
  async create(@Request() req: JwtPayload & Request, @Body() body: CreateApiTokenBody) {
    const input = validate(CreateApiTokenApiSchema, body);

    return this.apiTokenService.create(req.user.id, input);
  }

  @ApiNoContentResponse()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.API_TOKEN,
  })
  async delete(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    await this.apiTokenService.revoke(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: ApiTokenListOutput })
  async findAll(@Request() req: JwtPayload & Request) {
    return this.apiTokenService.findAll(req.user.id);
  }

  @Patch(':id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.API_TOKEN,
  })
  @ZodResponse({ status: 200, type: ApiTokenItemOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateApiTokenBody,
  ) {
    const input = validate(UpdateApiTokenApiSchema, body);

    return this.apiTokenService.update(req.user.id, id, input);
  }
}

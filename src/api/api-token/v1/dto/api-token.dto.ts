import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const ApiTokenScopeApiSchema = z.enum(ApiTokenScope);
export const ApiTokenExpiryChoiceApiSchema = z.enum(['DAYS_90', 'NEVER', 'YEAR_1']);
export const ApiTokenStateApiSchema = z.enum(['ACTIVE', 'EXPIRED', 'NO_ACCESS', 'REVOKED']);

export const ApiTokenItemApiSchema = z.object({
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().nullable(),
  id: z.uuid(),
  lastUsedAt: z.iso.datetime().nullable(),
  name: z.string(),
  owner: z.enum(OwnerType),
  ownerId: z.uuid(),
  // Null when the family is no longer readable (NO_ACCESS): the name is never leaked.
  ownerName: z.string().nullable(),
  prefix: z.string(),
  scope: ApiTokenScopeApiSchema,
  state: ApiTokenStateApiSchema,
});

export const ApiTokenListApiSchema = z.object({
  items: z.array(ApiTokenItemApiSchema),
});

export const CreateApiTokenApiSchema = z.object({
  expiresIn: ApiTokenExpiryChoiceApiSchema,
  name: z.string().trim().min(1).max(60),
  ownerId: z.uuid(),
  scope: ApiTokenScopeApiSchema,
});

export const ApiTokenCreatedApiSchema = z.object({
  item: ApiTokenItemApiSchema,
  token: z.string(),
});

export type ApiTokenItemApi = z.infer<typeof ApiTokenItemApiSchema>;
export type CreateApiTokenApiInput = z.infer<typeof CreateApiTokenApiSchema>;

export class ApiTokenCreatedOutput extends createZodDto(ApiTokenCreatedApiSchema) {}
export class ApiTokenItemOutput extends createZodDto(ApiTokenItemApiSchema) {}
export class ApiTokenListOutput extends createZodDto(ApiTokenListApiSchema) {}
export class CreateApiTokenBody extends createZodDto(CreateApiTokenApiSchema) {}

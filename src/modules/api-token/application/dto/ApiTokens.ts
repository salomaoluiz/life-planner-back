import { z } from 'zod';

import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 165 FR 18-22: API token use case inputs. The owner access list is resolved by the API layer (the module never
// imports the family module).
export const ApiTokenAccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);

export const CreateApiTokenSchema = z.object({
  accessibleOwners: ApiTokenAccessibleOwnersSchema,
  defaultAccountId: z.string().min(1).nullish(),
  defaultCreditCardId: z.string().min(1).nullish(),
  expiresIn: z.enum(['DAYS_90', 'NEVER', 'YEAR_1']),
  name: z.string().trim().min(1).max(60),
  ownerId: z.string().min(1),
  scope: z.enum(ApiTokenScope),
  userId: z.string().min(1),
});
export type CreateApiTokenInput = z.input<typeof CreateApiTokenSchema>;

// Spec 166 FR 12: only the name and the default destination change; setting one clears the other.
export const UpdateApiTokenSchema = z
  .object({
    defaultAccountId: z.string().min(1).nullish(),
    defaultCreditCardId: z.string().min(1).nullish(),
    id: z.string().min(1),
    name: z.string().trim().min(1).max(60).optional(),
    userId: z.string().min(1),
  })
  .refine((value) => !(value.defaultAccountId && value.defaultCreditCardId), {
    message: 'Only one default destination',
  });
export type UpdateApiTokenInput = z.input<typeof UpdateApiTokenSchema>;

export const ListApiTokensSchema = z.object({ userId: z.string().min(1) });
export type ListApiTokensInput = z.input<typeof ListApiTokensSchema>;

export const RevokeApiTokenSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
});
export type RevokeApiTokenInput = z.input<typeof RevokeApiTokenSchema>;

export const AuthenticateApiTokenSchema = z.object({ token: z.string().min(1) });
export type AuthenticateApiTokenInput = z.input<typeof AuthenticateApiTokenSchema>;

export const DeleteApiTokensByOwnerSchema = z.object({
  owner: z.enum(OwnerType),
  ownerId: z.string().min(1),
});
export interface AuthenticatedApiToken {
  defaultAccountId: null | string;
  defaultCreditCardId: null | string;
  id: string;
  owner: OwnerType;
  ownerId: string;
  scope: ApiTokenScope;
  userId: string;
}
export type DeleteApiTokensByOwnerInput = z.input<typeof DeleteApiTokensByOwnerSchema>;

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { USER_LANGUAGES } from '@user/domain/enum';

// Fix 14: exactly one key. Strict, so this route never grows into a copy of `PATCH /user/:id`.
export const UpdateMeApiSchema = z.strictObject({ language: z.enum(USER_LANGUAGES) });

export class UpdateMeInput extends createZodDto(UpdateMeApiSchema) {}

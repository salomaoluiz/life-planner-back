import { z } from 'zod';

import { USER_LANGUAGES, UserLanguage } from '@user/domain/enum';

export const UpdateUserLanguageSchema = z.object({
  id: z.uuid(),
  language: z.enum(USER_LANGUAGES),
});

export type UpdateUserLanguageInput = z.infer<typeof UpdateUserLanguageSchema>;
export type UpdateUserLanguageOutput = {
  id: string;
  language: null | UserLanguage;
};

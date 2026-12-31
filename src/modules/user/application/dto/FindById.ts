import { z } from 'zod';

import { UserLanguage } from '@user/domain/enum';

export const FindByIdSchema = z.object({
  id: z.uuid(),
});

export type FindByIdInput = z.infer<typeof FindByIdSchema>;
export type FindByIdOutput = {
  email: string;
  id: string;
  language: null | UserLanguage;
  name: string;
  photoUrl?: string;
};

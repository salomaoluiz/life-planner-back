import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TransactionType } from '@finance/domain/enum';
import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

// Spec 129 FR 6: short keys because the payload holds up to 1,000 entries.
// d description, t type, o owner, a account, c card, k category, g tag ids, cur currency,
// n count, s score, u last used (YYYY-MM-DD), f fixed amount (cents).
const DescriptionDictionaryEntryApiSchema = z.strictObject({
  a: z.uuid().optional(),
  c: z.uuid().optional(),
  cur: z.enum(SUPPORTED_CURRENCIES),
  d: z.string(),
  f: z.number().int().optional(),
  g: z.array(z.uuid()).optional(),
  k: z.uuid(),
  n: z.number().int(),
  o: z.uuid(),
  s: z.number(),
  t: z.enum(TransactionType),
  u: z.string(),
});

const OwnedLookupApiSchema = z.object({
  currency: z.enum(SUPPORTED_CURRENCIES),
  name: z.string(),
  ownerId: z.uuid(),
  status: z.string(),
});

export const DescriptionDictionaryApiSchema = z.object({
  entries: z.array(DescriptionDictionaryEntryApiSchema),
  lookups: z.object({
    accounts: z.record(z.string(), OwnedLookupApiSchema),
    cards: z.record(z.string(), OwnedLookupApiSchema),
    categories: z.record(
      z.string(),
      z.object({
        color: z.string(),
        icon: z.string(),
        name: z.string(),
        // Owner ids the category is usable in (its scopes).
        scope: z.array(z.uuid()),
        status: z.string(),
        type: z.enum(TransactionType),
      }),
    ),
    tags: z.record(z.string(), z.object({ name: z.string() })),
  }),
  // Payload format; the app discards a stored copy with another version.
  version: z.literal(1),
});

export class DescriptionDictionaryOutput extends createZodDto(DescriptionDictionaryApiSchema) {}

import { FindMeDtoSchema } from './find-me.dto';

const base = { email: 'test@example.com', id: 'user-id', name: 'Test User' };

describe('FindMeDtoSchema', () => {
  it('SHOULD accept families: []', () => {
    expect(FindMeDtoSchema.safeParse({ ...base, families: [], language: null }).success).toBe(true);
  });

  it('SHOULD accept a family with id, name and status', () => {
    const family = { id: 'family-id', name: 'Test Family', status: 'ARCHIVED' };

    expect(FindMeDtoSchema.safeParse({ ...base, families: [family], language: null }).success).toBe(
      true,
    );
  });

  it.each([[{ id: 'family-id', name: 'Test Family' }], [{ id: 'f', name: 'n', status: 'GONE' }]])(
    'SHOULD reject the family %p',
    (family) => {
      expect(
        FindMeDtoSchema.safeParse({ ...base, families: [family], language: null }).success,
      ).toBe(false);
    },
  );
});

describe('FindMeDtoSchema language (fix 14)', () => {
  it.each(['en-US', 'pt-BR', null])('SHOULD accept language %p', (language) => {
    expect(FindMeDtoSchema.safeParse({ ...base, families: [], language }).success).toBe(true);
  });

  it.each(['fr-FR', undefined])('SHOULD reject language %p', (language) => {
    expect(FindMeDtoSchema.safeParse({ ...base, families: [], language }).success).toBe(false);
  });
});

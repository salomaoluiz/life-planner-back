import { UpdateMeApiSchema } from './update-me.dto';

describe('UpdateMeApiSchema', () => {
  it.each(['en-US', 'pt-BR'])('SHOULD accept language %s', (language) => {
    expect(UpdateMeApiSchema.safeParse({ language }).success).toBe(true);
  });

  it.each([
    [{ language: 'fr-FR' }],
    [{}],
    [{ name: 'x' }],
    [{ id: 'user-id', language: 'pt-BR' }],
    [{ language: 'pt-BR', name: 'x' }],
  ])('SHOULD reject %p', (body) => {
    expect(UpdateMeApiSchema.safeParse(body).success).toBe(false);
  });
});

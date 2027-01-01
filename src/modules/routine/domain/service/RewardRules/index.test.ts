import { assertActiveCount, assertReward, nameKey, normalizeDescription } from './index';

describe('RewardRules', () => {
  it('SHOULD make the same key for names that differ in accents, case AND spaces', () => {
    expect(nameKey('  Café  da Manhã ')).toBe('cafe da manha');
    expect(nameKey('CAFE DA MANHA')).toBe(nameKey('Café da manhã'));
  });

  it('SHOULD accept a valid reward AND refuse a bad name, points or description', () => {
    expect(() => assertReward({ description: 'x', name: 'Movie', points: 30 })).not.toThrow();
    expect(() => assertReward({ name: '   ', points: 30 })).toThrow();
    expect(() => assertReward({ name: 'a'.repeat(61), points: 30 })).toThrow();
    expect(() => assertReward({ name: 'Movie', points: 0 })).toThrow();
    expect(() => assertReward({ name: 'Movie', points: 100_001 })).toThrow();
    expect(() => assertReward({ name: 'Movie', points: 1.5 })).toThrow();
    expect(() =>
      assertReward({ description: 'd'.repeat(201), name: 'Movie', points: 3 }),
    ).toThrow();
  });

  it('SHOULD refuse the 51st active reward', () => {
    expect(() => assertActiveCount(49)).not.toThrow();
    expect(() => assertActiveCount(50)).toThrow(expect.objectContaining({ code: 'REWARD_LIMIT' }));
  });

  it('SHOULD turn a blank description into none', () => {
    expect(normalizeDescription('  ')).toBeNull();
    expect(normalizeDescription(undefined)).toBeNull();
    expect(normalizeDescription(' hi ')).toBe('hi');
  });
});

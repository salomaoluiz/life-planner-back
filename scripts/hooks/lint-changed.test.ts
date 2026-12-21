import { evaluate } from './evaluate';

const file = 'lint-changed.mjs';

describe('selectLintFiles', () => {
  it('SHOULD keep only existing TypeScript files under the lint roots, sorted AND without duplicates', () => {
    const result = evaluate(
      file,
      `return m.selectLintFiles(['src/b.ts', 'src/b.ts', 'README.md', 'src/a.ts', 'package.json', 'scripts/x.ts', '.claude/x.ts', 'test/t.ts'], () => true);`,
    );

    expect(result).toEqual(['src/a.ts', 'src/b.ts', 'test/t.ts']);
  });

  it('SHOULD drop deleted files', () => {
    expect(evaluate(file, `return m.selectLintFiles(['src/a.ts'], () => false);`)).toEqual([]);
  });
});

describe('main', () => {
  it('SHOULD run eslint with the cache on the changed files', () => {
    const result = evaluate(
      file,
      `const calls = [];
       const run = (command, args) => {
         calls.push([command, args]);
         return { status: command === 'yarn' ? 3 : 0, stdout: args[0] === 'diff' ? 'src/c.ts\\n' : '' };
       };
       const code = m.main(run, () => true);
       return { code, last: calls.at(-1), cache: m.CACHE_ARGS };`,
    ) as { cache: string[]; code: number; last: [string, string[]] };

    expect(result.code).toBe(3);
    expect(result.last).toEqual([
      'yarn',
      ['eslint', '--no-warn-ignored', ...result.cache, 'src/c.ts'],
    ]);
    expect(result.cache).toContain('node_modules/.cache/eslint/');
  });

  it('SHOULD say so AND exit 0 WHEN nothing changed', () => {
    expect(evaluate(file, `return m.main(() => ({ status: 0, stdout: '' }), () => true);`)).toBe(0);
  });
});

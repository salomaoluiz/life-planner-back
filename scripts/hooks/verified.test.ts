import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join, resolve } from 'node:path';

import { evaluate } from './evaluate';

const file = 'verified.mjs';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// In-memory dependencies, declared inside the child Node process that loads the ES module.
const setup = (overrides = '') => `
  const stamps = new Map();
  const logs = [];
  const calls = [];
  const deps = {
    hasStamp: (path) => stamps.has(path),
    isClean: () => true,
    listStamps: () => [...stamps.keys()].map((path) => path.split('/').pop()),
    log: (line) => logs.push(line),
    now: () => 1_000_000_000,
    removeStamp: (path) => stamps.delete(path),
    run: async (command) => { calls.push(command); return 0; },
    stampDir: () => '/git/life-planner-verified',
    stampTime: (path) => stamps.get(path) ?? 0,
    treeHash: () => 'tree1',
    writeStamp: (dir, path) => stamps.set(path, 1_000_000_000),
  };
  ${overrides}
  const request = { command: ['yarn', 'lint'], name: 'lint' };
  const report = (code) => ({ code, calls, logs, stamps: [...stamps.keys()].sort() });
`;

describe('parseArgs', () => {
  it('SHOULD split the name and the command around the separator', () => {
    expect(evaluate(file, `return m.parseArgs(['lint', '--', 'yarn', 'lint']);`)).toEqual({
      command: ['yarn', 'lint'],
      name: 'lint',
    });
  });

  it('SHOULD refuse a missing command, separator or a bad name', () => {
    expect(
      evaluate(
        file,
        `return [['lint'], ['lint', '--'], ['lint', 'yarn', 'lint'], ['../x', '--', 'yarn'], []].map((argv) => m.parseArgs(argv));`,
      ),
    ).toEqual([null, null, null, null, null]);
  });
});

describe('verify', () => {
  it('SHOULD run the command AND write the stamp WHEN there is no stamp (miss)', () => {
    expect(evaluate(file, `${setup()} return report(await m.verify(request, deps));`)).toEqual({
      calls: [['yarn', 'lint']],
      code: 0,
      logs: [],
      stamps: ['/git/life-planner-verified/lint-tree1'],
    });
  });

  it('SHOULD skip the command WHEN the same clean tree already passed (hit)', () => {
    const result = evaluate(
      file,
      `${setup()}
       stamps.set('/git/life-planner-verified/lint-tree1', 1_000_000_000);
       return report(await m.verify(request, deps));`,
    );

    expect(result).toMatchObject({
      calls: [],
      code: 0,
      logs: ['lint: already passed on this tree, skipped'],
    });
  });

  it('SHOULD run again WHEN the tree hash changed', () => {
    const result = evaluate(
      file,
      `${setup(`deps.treeHash = () => 'tree2';`)}
       stamps.set('/git/life-planner-verified/lint-tree1', 1_000_000_000);
       return report(await m.verify(request, deps));`,
    ) as { calls: string[][] };

    expect(result.calls).toEqual([['yarn', 'lint']]);
  });

  it('SHOULD run AND not stamp WHEN the working tree is dirty', () => {
    const result = evaluate(
      file,
      `${setup(`deps.isClean = () => false;`)} return report(await m.verify(request, deps));`,
    );

    expect(result).toEqual({
      calls: [['yarn', 'lint']],
      code: 0,
      logs: ['lint: the working tree is not clean, not stamped'],
      stamps: [],
    });
  });

  it('SHOULD return the exit code AND not stamp WHEN the command fails', () => {
    const result = evaluate(
      file,
      `${setup(`deps.run = async () => 1;`)} return report(await m.verify(request, deps));`,
    ) as { code: number; stamps: string[] };

    expect(result.code).toBe(1);
    expect(result.stamps).toEqual([]);
  });

  it('SHOULD not stamp WHEN the tree changed while the command ran', () => {
    const result = evaluate(
      file,
      `${setup(`let clean = true; deps.isClean = () => clean; deps.run = async () => { clean = false; return 0; };`)}
       return report(await m.verify(request, deps));`,
    ) as { stamps: string[] };

    expect(result.stamps).toEqual([]);
  });

  it('SHOULD remove stamps older than 7 days WHEN a new one is written (cleanup)', () => {
    const result = evaluate(
      file,
      `${setup()}
       stamps.set('/git/life-planner-verified/lint-old', 1_000_000_000 - ${MAX_AGE_MS} - 1);
       stamps.set('/git/life-planner-verified/lint-recent', 1_000_000_000 - 1000);
       return report(await m.verify(request, deps));`,
    ) as { stamps: string[] };

    expect(result.stamps).toEqual([
      '/git/life-planner-verified/lint-recent',
      '/git/life-planner-verified/lint-tree1',
    ]);
  });
});

describe('main', () => {
  it('SHOULD print usage AND exit 2 WHEN the arguments are wrong', () => {
    const child = spawnSync('node', [resolve(__dirname, file), 'lint'], { encoding: 'utf8' });

    expect(child.status).toBe(2);
    expect(child.stderr).toContain('usage:');
  });
});

describe('verified.mjs in a real repository', () => {
  const script = resolve(__dirname, file);
  const git = (cwd: string, ...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], {
      cwd,
      encoding: 'utf8',
    });
  const run = (cwd: string, env: NodeJS.ProcessEnv) =>
    spawnSync('node', [script, 'check', '--', 'node', '-e', '0'], {
      cwd,
      encoding: 'utf8',
      env,
    });

  it('SHOULD skip on the second run of a clean tree AND run again after a change', () => {
    const repo = mkdtempSync(join(os.tmpdir(), 'verified-repo-'));
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      TMPDIR: mkdtempSync(join(os.tmpdir(), 'heavy-')),
    };
    delete env.LIFE_PLANNER_HEAVY_LOCK;
    git(repo, 'init', '-q');
    writeFileSync(join(repo, 'a.txt'), 'a');
    git(repo, 'add', 'a.txt');
    git(repo, 'commit', '-q', '-m', 'init');

    expect(run(repo, env).stdout).not.toContain('skipped');
    expect(run(repo, env).stdout).toContain('check: already passed on this tree, skipped');

    writeFileSync(join(repo, 'a.txt'), 'changed');
    git(repo, 'commit', '-q', '-am', 'change');

    expect(run(repo, env).stdout).not.toContain('skipped');
  });
});

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The hook scripts are ES modules; Jest here is CommonJS, so each module is loaded by a child Node process.
// `body` runs with the module namespace as `m` and must return a JSON-serializable value.
export function evaluate(file: string, body: string): unknown {
  const url = pathToFileURL(resolve(__dirname, file)).href;
  const program = `import * as m from ${JSON.stringify(url)};
const result = await (async () => { ${body} })();
process.stdout.write('\\n' + JSON.stringify(result ?? null));`;
  const child = spawnSync('node', ['--input-type=module', '-e', program], { encoding: 'utf8' });

  if (child.status !== 0) {
    throw new Error(child.stderr);
  }

  return JSON.parse(child.stdout.trim().split('\n').pop() ?? 'null');
}

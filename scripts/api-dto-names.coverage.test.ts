import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// Fix 15 gate: `nestjs-zod` registers every `createZodDto` class in the OpenAPI components under its class name, so two
// exported classes with the same name overwrite each other (and the next major refuses to start). Every DTO class name
// is unique across `src/api`; inside a module use the feature prefix (`TripDayOutput`, not `DayOutput`).
const root = join(__dirname, '..');
const apiDir = join(root, 'src/api');
const DTO_CLASS = /export\s+class\s+(\w+)\s+extends\s+createZodDto\s*\(/g;

export function findDuplicateDtoNames(sources: Record<string, string>): string[] {
  const seen = new Map<string, string[]>();
  for (const [file, text] of Object.entries(sources)) {
    for (const match of text.matchAll(DTO_CLASS)) {
      seen.set(match[1], [...(seen.get(match[1]) ?? []), file]);
    }
  }
  return [...seen.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([name, files]) => `${name}: ${files.join(', ')}`)
    .sort();
}

function dtoFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return dtoFiles(path);
    return entry.name.endsWith('.dto.ts') ? [path] : [];
  });
}

describe('createZodDto class names are unique across src/api', () => {
  it('has no two exported DTO classes with the same name', () => {
    const sources = Object.fromEntries(
      dtoFiles(apiDir).map((file) => [relative(root, file), readFileSync(file, 'utf8')]),
    );
    expect(findDuplicateDtoNames(sources)).toEqual([]);
  });

  it('reports the name and both files when a name is declared twice (multi-line too)', () => {
    const duplicates = findDuplicateDtoNames({
      'src/api/a/a.dto.ts': 'export class DayOutput extends createZodDto(A) {}',
      'src/api/b/b.dto.ts': 'export class DayOutput\n  extends createZodDto(B) {}',
      'src/api/c/c.dto.ts': 'export class OtherOutput extends createZodDto(C) {}',
    });
    expect(duplicates).toEqual(['DayOutput: src/api/a/a.dto.ts, src/api/b/b.dto.ts']);
  });
});

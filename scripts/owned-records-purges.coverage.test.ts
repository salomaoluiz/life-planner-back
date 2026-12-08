import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { OWNED_MODELS_NOT_PURGED, PURGED_MODELS } from '../src/api/user/v1/owned-records-purges';

// Fix-11 gate: account deletion must leave nothing behind. Every model that carries an owner (`owner` + `owner_id`) or
// hangs from one through a foreign key is either deleted by a registered purge, removed by a database cascade from one
// that is (or from the user row), or listed in OWNED_MODELS_NOT_PURGED with its reason. A new owned model with none of
// the three fails here with its name.
const schema = readFileSync(join(__dirname, '../prisma/schema.prisma'), 'utf8');

interface Relation {
  onDelete: string;
  target: string;
}

const models = new Map<string, string>();

for (const block of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  models.set(block[1], block[2]);
}

const relations = new Map<string, Relation[]>();

for (const [name, body] of models) {
  const found: Relation[] = [];

  for (const line of body.matchAll(/^\s+\w+\s+(\w+)\??\s+@relation\(([^)]*fields:[^)]*)\)/gm)) {
    found.push({
      onDelete: /onDelete:\s*(\w+)/.exec(line[2])?.[1] ?? 'default',
      target: line[1],
    });
  }
  relations.set(name, found);
}

function ownedModels(): string[] {
  const owned = new Set(
    [...models]
      .filter(([, body]) => /^\s+owner\s+OwnerType/m.test(body) && /^\s+owner_id\s/m.test(body))
      .map(([name]) => name),
  );
  let changed = true;

  while (changed) {
    changed = false;
    for (const [name, found] of relations) {
      if (!owned.has(name) && found.some((relation) => owned.has(relation.target))) {
        owned.add(name);
        changed = true;
      }
    }
  }

  return [...owned].sort();
}

// The models a delete of the user row, or of a purged model, removes through `onDelete: Cascade` (transitively).
function coveredModels(): Set<string> {
  const covered = new Set<string>(['User', ...Object.values(PURGED_MODELS).flat()]);
  let changed = true;

  while (changed) {
    changed = false;
    for (const [name, found] of relations) {
      const cascades = found.some(
        (relation) => relation.onDelete === 'Cascade' && covered.has(relation.target),
      );

      if (!covered.has(name) && cascades) {
        covered.add(name);
        changed = true;
      }
    }
  }

  return covered;
}

describe('account deletion coverage', () => {
  const covered = coveredModels();

  it.each(ownedModels())(
    'SHOULD purge, cascade or document %s (add it to PURGED_MODELS or OWNED_MODELS_NOT_PURGED)',
    (model) => {
      expect(covered.has(model) || model in OWNED_MODELS_NOT_PURGED).toBe(true);
    },
  );

  it('SHOULD only list models that exist in the schema', () => {
    const listed = [
      ...Object.values(PURGED_MODELS).flat(),
      ...Object.keys(OWNED_MODELS_NOT_PURGED),
    ];

    expect(listed.filter((model) => !models.has(model))).toEqual([]);
  });

  it('SHOULD find the owned models it expects (the scan itself works)', () => {
    expect(ownedModels()).toEqual(
      expect.arrayContaining([
        'FinancialAccount',
        'FinancialSplit',
        'FinancialTransfer',
        'StockLot',
      ]),
    );
  });
});

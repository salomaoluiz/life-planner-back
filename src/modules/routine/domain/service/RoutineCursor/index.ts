export interface RoutineCursor {
  id: string;
  key: string;
}

// The list keyset: `(lower(immutable_unaccent(name)), id)`, carried as opaque base64url JSON.
export function decodeRoutineCursor(raw: string): null | RoutineCursor {
  try {
    const value: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));

    if (typeof value !== 'object' || value === null) {
      return null;
    }

    const { id, k } = value as Record<string, unknown>;

    return typeof id === 'string' && id.length > 0 && typeof k === 'string' ? { id, key: k } : null;
  } catch {
    return null;
  }
}
export function encodeRoutineCursor(cursor: RoutineCursor): string {
  return Buffer.from(JSON.stringify({ id: cursor.id, k: cursor.key })).toString('base64url');
}

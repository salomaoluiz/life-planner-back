import { CommentText } from './index';

describe('CommentText', () => {
  it('SHOULD parse the mention tokens once each', () => {
    expect(CommentText.parse('oi @{u1} e @{u2} e @{u1}')).toEqual({
      mentions: ['u1', 'u2'],
      tokens: ['u1', 'u2', 'u1'],
    });
    expect(CommentText.parse('sem menção')).toEqual({ mentions: [], tokens: [] });
  });

  it('SHOULD validate empty, too long and too many lines, trimming first', () => {
    expect(CommentText.validate('   \n ', {})).toEqual({ ok: false, reason: 'EMPTY' });
    expect(CommentText.validate('a'.repeat(501), {})).toEqual({ ok: false, reason: 'TOO_LONG' });
    expect(CommentText.validate('a'.repeat(500), {})).toEqual({ ok: true, text: 'a'.repeat(500) });
    expect(CommentText.validate(Array(11).fill('x').join('\n'), {})).toEqual({
      ok: false,
      reason: 'TOO_MANY_LINES',
    });
    expect(CommentText.validate('  oi  ', {})).toEqual({ ok: true, text: 'oi' });
  });

  it('SHOULD count an emoji as one code point AND a token as @ plus the name', () => {
    expect(CommentText.visibleLength('😀'.repeat(500), {})).toBe(500);
    expect(CommentText.validate('😀'.repeat(500), {}).ok).toBe(true);
    expect(CommentText.visibleLength('@{u2}', { u2: 'Ana' })).toBe(4);
    expect(CommentText.visibleLength('@{u9}', {})).toBe('@Ex-membro'.length);
  });

  it('SHOULD render names AND fall back to the former member for null or unknown ids', () => {
    expect(CommentText.render('oi @{u1} @{u2} @{u3}', { u1: 'Ana', u2: null })).toBe(
      'oi @Ana @Ex-membro @Ex-membro',
    );
  });

  it('SHOULD cut the excerpt at 80 characters with an ellipsis', () => {
    expect(CommentText.excerpt('a'.repeat(80))).toBe('a'.repeat(80));
    expect(CommentText.excerpt('a'.repeat(81))).toBe(`${'a'.repeat(80)}…`);
    expect(CommentText.excerpt('a\n b', 80)).toBe('a b');
  });
});

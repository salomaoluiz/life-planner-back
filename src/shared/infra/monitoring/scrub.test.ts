import { redactSearch, scrub, scrubEvent } from './scrub';

describe('GIVEN redactSearch', () => {
  it('SHOULD redact q wherever it appears', () => {
    expect(redactSearch('/v1/t?from=a&q=milk%20x&to=b')).toBe('/v1/t?from=a&q=[redacted]&to=b');
    expect(redactSearch('/v1/t?q=a&q=b')).toBe('/v1/t?q=[redacted]&q=[redacted]');
  });
});

describe('GIVEN scrub', () => {
  it.each([
    'password',
    'Token',
    'refreshToken',
    'accessToken',
    'Authorization',
    'email',
    'name',
    'description',
    'notes',
    'amount',
    'body',
  ])('SHOULD drop the key %s', (key) => {
    expect(scrub({ keep: 1, [key]: 'x', nested: { [key]: 'x', ok: true } })).toEqual({
      keep: 1,
      nested: { ok: true },
    });
  });

  it('SHOULD not throw on circular values', () => {
    const value: Record<string, unknown> = { a: 1 };
    value.self = value;

    expect(scrub(value)).toEqual({ a: 1, self: '[circular]' });
  });
});

describe('GIVEN scrubEvent', () => {
  it('SHOULD strip body, cookies and sensitive headers and redact q', () => {
    const event = scrubEvent({
      breadcrumbs: [{ data: { url: '/a?q=secret' } }],
      request: {
        cookies: { s: '1' },
        data: { amount: 1 },
        headers: { accept: 'json', Authorization: 'Bearer x', cookie: 'c' },
        query_string: 'q=secret&from=1',
        url: '/a?q=secret',
      },
      user: { id: 'u1', ...{ email: 'a@b.c' } },
    });

    expect(event.request).toEqual({
      headers: { accept: 'json' },
      query_string: 'q=[redacted]&from=1',
      url: '/a?q=[redacted]',
    });
    expect(event.breadcrumbs).toEqual([{ data: { url: '/a?q=[redacted]' } }]);
    expect(event.user).toEqual({ id: 'u1' });
  });
});

describe('GIVEN a calendar feed link (spec 153)', () => {
  it('SHOULD never keep the token in a request url or a breadcrumb', () => {
    const url = 'https://api.example.com/api/v1/travel/calendar/2f6c.Qm9x.ics?x=1';
    const event = scrubEvent({ breadcrumbs: [{ data: { url } }], request: { url } });

    expect(JSON.stringify(event)).not.toContain('2f6c.Qm9x');
    expect(event.request).toEqual({
      headers: {},
      url: 'https://api.example.com/api/v1/travel/calendar/[redacted]?x=1',
    });
  });
});

describe('GIVEN a scoped API token (spec 165)', () => {
  const token = 'lpt_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

  it('SHOULD redact lpt_ tokens in strings, urls, query strings, extra AND breadcrumbs', () => {
    const event = scrubEvent({
      breadcrumbs: [{ data: { note: `bearer ${token}`, url: `/a?t=${token}` } }],
      extra: { detail: `${token} failed`, nested: [{ value: token }] },
      request: { query_string: `q=${token}`, url: `https://api.example.com/a?token=${token}` },
    });

    const serialized = JSON.stringify(event);

    expect(serialized).not.toContain(token);
    expect(event.extra).toEqual({
      detail: '[redacted] failed',
      nested: [{ value: '[redacted]' }],
    });
    expect(event.request).toEqual({
      headers: {},
      query_string: 'q=[redacted]',
      url: 'https://api.example.com/a?token=[redacted]',
    });
  });

  it('SHOULD leave ordinary text untouched', () => {
    expect(redactSearch('the lpt prefix and plain text')).toBe('the lpt prefix and plain text');
    expect(scrub({ ok: 'value' })).toEqual({ ok: 'value' });
  });
});

describe('GIVEN the text of an occurrence comment (spec 190)', () => {
  it('SHOULD never keep the body of a comment request or a comment object in an event', () => {
    const event = scrubEvent({
      breadcrumbs: [{ data: { url: '/api/v1/routines/tasks/t1/occurrences/2026-12-23/comments' } }],
      extra: { comment: { body: 'the text @{user-2}', id: 'c1' } },
      request: {
        data: { body: 'the text @{user-2}' },
        url: '/api/v1/routines/tasks/t1/occurrences/2026-12-23/comments',
      },
    });

    expect(JSON.stringify(event)).not.toContain('the text');
    expect(event.extra).toEqual({ comment: { id: 'c1' } });
  });
});

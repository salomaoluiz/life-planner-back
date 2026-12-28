import { ExecutionContext } from '@nestjs/common';

import { InboxEtagInterceptor } from '@api/finance/v1/inbox-etag';
import { NotModifiedException } from '@shared/infra/http/not-modified';
import {
  HttpRequest,
  HttpResponse,
  lastValueFrom,
  valueStream,
} from '@shared/infra/http/request-context';

jest.useFakeTimers({ now: new Date('2026-11-05T12:00:00Z') });

const userId = 'user-id';
const response = { setHeader: jest.fn() };
let request: Record<string, unknown>;

function contextOf(): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request as unknown as HttpRequest,
      getResponse: () => response as unknown as HttpResponse,
    }),
  } as unknown as ExecutionContext;
}
function newRequest(overrides: Record<string, unknown> = {}): void {
  request = {
    headers: {},
    method: 'GET',
    originalUrl: '/api/v1/finance/inbox?ownerId=user-id',
    path: '/api/v1/finance/inbox',
    query: { ownerId: userId },
    user: { id: userId },
    ...overrides,
  };
}

const interceptor = new InboxEtagInterceptor();

async function run(data: unknown = { count: 1, items: [] }): Promise<unknown> {
  return lastValueFrom(interceptor.intercept(contextOf(), { handle: () => valueStream(data) }));
}

beforeEach(() => {
  jest.clearAllMocks();
  newRequest();
});

describe('GIVEN InboxEtagInterceptor', () => {
  it('SHOULD let a non-GET request through WITHOUT headers', async () => {
    newRequest({ method: 'POST' });

    expect(await run()).toEqual({ count: 1, items: [] });
    expect(response.setHeader).not.toHaveBeenCalled();
  });

  it('SHOULD send a weak ETag, the X-Data-Version and Cache-Control on a GET', async () => {
    const result = await run({ count: 2, items: [{ id: 'a' }] });

    expect(result).toEqual({ count: 2, items: [{ id: 'a' }] });
    expect(response.setHeader).toHaveBeenCalledWith('ETag', expect.stringMatching(/^W\//));
    expect(response.setHeader).toHaveBeenCalledWith('X-Data-Version', expect.any(String));
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-cache');
  });

  it('SHOULD answer 304 with the validators WHEN If-None-Match matches the payload', async () => {
    await run();
    const etag = response.setHeader.mock.calls.find(([name]) => name === 'ETag')?.[1] as string;
    const version = response.setHeader.mock.calls.find(
      ([name]) => name === 'X-Data-Version',
    )?.[1] as string;

    jest.clearAllMocks();
    newRequest({ headers: { 'if-none-match': etag } });

    await expect(run()).rejects.toBeInstanceOf(NotModifiedException);
    expect(response.setHeader).toHaveBeenCalledWith('ETag', etag);
    expect(response.setHeader).toHaveBeenCalledWith('X-Data-Version', version);
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-cache');
  });

  it('SHOULD let the request run with a new ETag WHEN an inbox write changed the payload', async () => {
    await run({ count: 1, items: [] });
    const etag = response.setHeader.mock.calls.find(([name]) => name === 'ETag')?.[1] as string;

    jest.clearAllMocks();
    newRequest({ headers: { 'if-none-match': etag } });
    const result = await run({ count: 2, items: [{ id: 'new' }] });

    expect(result).toEqual({ count: 2, items: [{ id: 'new' }] });
    expect(response.setHeader).toHaveBeenCalledWith('ETag', expect.not.stringMatching(etag));
  });

  it('SHOULD change the ETag WHEN the query, the caller or the day changes', async () => {
    async function etagOf(): Promise<string> {
      jest.clearAllMocks();
      await run();

      return response.setHeader.mock.calls.find(([name]) => name === 'ETag')?.[1] as string;
    }
    const base = await etagOf();

    newRequest({ originalUrl: '/api/v1/finance/inbox', query: {} });
    expect(await etagOf()).not.toBe(base);

    newRequest({ user: { id: 'other-user' } });
    expect(await etagOf()).not.toBe(base);

    newRequest();
    jest.setSystemTime(new Date('2026-11-06T12:00:00Z'));
    expect(await etagOf()).not.toBe(base);
  });

  it('SHOULD NOT send headers WHEN the handler fails', () => {
    expect(() =>
      interceptor.intercept(contextOf(), {
        handle: () => {
          throw new Error('boom');
        },
      }),
    ).toThrow('boom');
    expect(response.setHeader).not.toHaveBeenCalled();
  });

  it('SHOULD change the ETag WHEN an upcoming amount changes AND answer 304 for the same upcoming payload (spec 172)', async () => {
    function upcoming(amount: number) {
      return { from: '2027-01', items: [{ amount, key: 'FINANCING:a:2027-01' }] };
    }

    newRequest({
      originalUrl: '/api/v1/finance/inbox/upcoming',
      path: '/api/v1/finance/inbox/upcoming',
    });
    await run(upcoming(1000));
    const etag = response.setHeader.mock.calls.find(([name]) => name === 'ETag')?.[1] as string;

    jest.clearAllMocks();
    newRequest({
      headers: { 'if-none-match': etag },
      originalUrl: '/api/v1/finance/inbox/upcoming',
      path: '/api/v1/finance/inbox/upcoming',
    });

    await expect(run(upcoming(1000))).rejects.toBeInstanceOf(NotModifiedException);
    await expect(run(upcoming(1100))).resolves.toEqual(upcoming(1100));
  });
});

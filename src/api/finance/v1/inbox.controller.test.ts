import { HttpException, HttpStatus } from '@nestjs/common';
import { HTTP_CODE_METADATA, PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { DeferredJson } from '@api/activity/ActivityRecorder';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { TOKEN_SCOPE_KEY } from '@shared/infra/http/decorators/TokenScope';

import { InboxController } from './inbox.controller';
import { mocks, setup } from './inbox.controller.mocks';

const ownerId = '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';

it('SHOULD be served at /finance/inbox under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, InboxController)).toBe('finance/inbox');
  expect(Reflect.getMetadata(VERSION_METADATA, InboxController)).toBe('1');
});

describe('findAll', () => {
  it('SHOULD forward the JWT user without owners by default', async () => {
    const result = await setup.findAll(mocks.request, {});

    expect(mocks.inboxService.findAll).toHaveBeenCalledWith(mocks.userId, undefined);
    expect(result).toEqual(mocks.listApi);
  });

  it('SHOULD parse repeated ownerId params', async () => {
    await setup.findAll(mocks.request, { ownerId: [ownerId, mocks.userId] });

    expect(mocks.inboxService.findAll).toHaveBeenCalledWith(mocks.userId, [ownerId, mocks.userId]);
  });

  it('SHOULD throw ValidationError WHEN the ownerId is not a uuid', async () => {
    await expect(setup.findAll(mocks.request, { ownerId: 'abc' })).rejects.toThrow(ValidationError);
    expect(mocks.inboxService.findAll).not.toHaveBeenCalled();
  });
});

describe('findUpcoming (spec 172)', () => {
  const originId = '5a1e7c0b-3f4d-4b2a-8c9d-1e2f3a4b5c6d';

  it('SHOULD be GET /finance/inbox/upcoming', () => {
    expect(Reflect.getMetadata(PATH_METADATA, InboxController.prototype.findUpcoming)).toBe(
      'upcoming',
    );
  });

  it('SHOULD default to 12 months AND forward the parsed query', async () => {
    const result = await setup.findUpcoming(mocks.request, {});

    expect(result).toEqual(mocks.upcomingApi);
    expect(mocks.inboxUpcomingService.findAll).toHaveBeenCalledWith(mocks.userId, { months: 12 });
  });

  it('SHOULD coerce months, source, originId, today, locale AND owners', async () => {
    await setup.findUpcoming(mocks.request, {
      locale: 'en-US',
      months: '3',
      originId,
      ownerId: [ownerId],
      source: 'GOAL',
      today: '2026-12-23',
    });

    expect(mocks.inboxUpcomingService.findAll).toHaveBeenCalledWith(mocks.userId, {
      locale: 'en-US',
      months: 3,
      originId,
      ownerId: [ownerId],
      source: 'GOAL',
      today: '2026-12-23',
    });
  });

  it.each([
    ['months above 12', { months: '13' }],
    ['months below 1', { months: '0' }],
    ['originId without source', { originId }],
    ['a bad today', { today: '2026-13-40' }],
    ['a bad source', { source: 'API' }],
    ['a bad locale', { locale: 'fr-FR' }],
    ['a bad ownerId', { ownerId: 'abc' }],
  ])('SHOULD throw ValidationError for %s', async (_name, query) => {
    await expect(setup.findUpcoming(mocks.request, query)).rejects.toThrow(ValidationError);
    expect(mocks.inboxUpcomingService.findAll).not.toHaveBeenCalled();
  });
});

describe('count', () => {
  it('SHOULD forward the user and optional owners AND answer the count', async () => {
    expect(await setup.count(mocks.request, { ownerId })).toEqual({ count: 1 });
    expect(mocks.inboxService.count).toHaveBeenCalledWith(mocks.userId, [ownerId]);
    expect(await setup.count(mocks.request, {})).toEqual({ count: 1 });
    expect(mocks.inboxService.count).toHaveBeenLastCalledWith(mocks.userId, undefined);
  });

  it('SHOULD throw ValidationError WHEN the ownerId is not a uuid', async () => {
    await expect(setup.count(mocks.request, { ownerId: 'abc' })).rejects.toThrow(ValidationError);
  });
});

describe('discard / restore', () => {
  it('SHOULD answer 200 at POST :id/discard AND call the service with the JWT user', async () => {
    const result = await setup.discard(mocks.request, mocks.itemId);

    expect(mocks.inboxService.discard).toHaveBeenCalledWith(mocks.userId, mocks.itemId);
    expect(result).toEqual(mocks.itemApi);
    expect(Reflect.getMetadata(PATH_METADATA, InboxController.prototype.discard)).toBe(
      ':id/discard',
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, InboxController.prototype.discard)).toBe(200);
  });

  it('SHOULD answer 200 at POST :id/restore AND call the service with the JWT user', async () => {
    const result = await setup.restore(mocks.request, mocks.itemId);

    expect(mocks.inboxService.restore).toHaveBeenCalledWith(mocks.userId, mocks.itemId);
    expect(result).toEqual(mocks.itemApi);
    expect(Reflect.getMetadata(PATH_METADATA, InboxController.prototype.restore)).toBe(
      ':id/restore',
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, InboxController.prototype.restore)).toBe(200);
  });
});

describe('createExternal (spec 165 FR 20/24-29)', () => {
  const body = { amount: 'R$ 12,34', description: 'Padaria', source: 'Cartão Azul' };

  it('SHOULD be token-only with scope FINANCE_INBOX_CREATE', () => {
    expect(Reflect.getMetadata(TOKEN_SCOPE_KEY, InboxController.prototype.createExternal)).toBe(
      'FINANCE_INBOX_CREATE',
    );
  });

  it('SHOULD answer 201 with the new item through DeferredJson', async () => {
    const result = await setup.createExternal(mocks.externalRequest, body, mocks.response);

    expect(mocks.inboxService.createExternal).toHaveBeenCalledWith(mocks.apiToken, body);
    expect(result).toEqual(
      new DeferredJson(201, { id: mocks.itemId, message: 'Para lançar: Bakery · R$ 12,34' }),
    );
  });

  it('SHOULD answer 200 WHEN the item is a duplicate from the last 2 minutes', async () => {
    mocks.inboxService.createExternal.mockResolvedValueOnce({
      duplicate: true,
      id: mocks.itemId,
      message: 'Para lançar: Bakery · R$ 12,34',
    });

    const result = await setup.createExternal(mocks.externalRequest, body, mocks.response);

    expect(result).toEqual(
      new DeferredJson(200, { id: mocks.itemId, message: 'Para lançar: Bakery · R$ 12,34' }),
    );
  });

  it('SHOULD set Retry-After AND rethrow WHEN the rate limit answers 429', async () => {
    const error = new HttpException(
      { code: 'RATE_LIMIT_EXCEEDED', message: 'Slow down', retryAfterSeconds: 42 },
      HttpStatus.TOO_MANY_REQUESTS,
    );

    mocks.inboxService.createExternal.mockRejectedValueOnce(error);

    await expect(setup.createExternal(mocks.externalRequest, body, mocks.response)).rejects.toBe(
      error,
    );
    expect(mocks.responseSetHeader).toHaveBeenCalledWith('Retry-After', '42');
  });

  it('SHOULD rethrow other errors without setting Retry-After', async () => {
    const error = new HttpException({ code: 'AMOUNT_INVALID' }, 422);

    mocks.inboxService.createExternal.mockRejectedValueOnce(error);

    await expect(setup.createExternal(mocks.externalRequest, body, mocks.response)).rejects.toBe(
      error,
    );
    expect(mocks.responseSetHeader).not.toHaveBeenCalled();
  });
});

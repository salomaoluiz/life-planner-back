import { HTTP_CODE_METADATA, PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { ValidationError } from '@shared/domain/error/ValidationError';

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

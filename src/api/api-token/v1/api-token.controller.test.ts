import { HTTP_CODE_METADATA, PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { ApiTokenController } from './api-token.controller';
import { mocks, setup } from './api-token.controller.mocks';

it('SHOULD be served at /api-tokens under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, ApiTokenController)).toBe('api-tokens');
  expect(Reflect.getMetadata(VERSION_METADATA, ApiTokenController)).toBe('1');
});

describe('findAll', () => {
  it('SHOULD list the tokens of the JWT user', async () => {
    const result = await setup.findAll(mocks.request);

    expect(mocks.service.findAll).toHaveBeenCalledWith(mocks.userId);
    expect(result).toEqual({ items: [mocks.itemApi] });
  });
});

describe('create', () => {
  const body = {
    expiresIn: 'NEVER' as const,
    name: 'iPhone Wallet',
    ownerId: '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d',
    scope: 'FINANCE_INBOX_CREATE' as const,
  };

  it('SHOULD validate the body, call the service AND answer 201 with the item and token', async () => {
    const result = await setup.create(mocks.request, body as never);

    expect(mocks.service.create).toHaveBeenCalledWith(mocks.userId, {
      ...body,
      name: 'iPhone Wallet',
    });
    expect(result).toEqual(mocks.createdApi);
  });

  it('SHOULD trim the name before calling the service', async () => {
    await setup.create(mocks.request, { ...body, name: '  Wallet  ' } as never);

    expect(mocks.service.create).toHaveBeenCalledWith(
      mocks.userId,
      expect.objectContaining({ name: 'Wallet' }),
    );
  });

  it.each([
    ['a missing body', undefined],
    ['an empty name', { ...body, name: '   ' }],
    ['a name over 60 characters', { ...body, name: 'x'.repeat(61) }],
    ['a non-uuid owner', { ...body, ownerId: 'abc' }],
    ['an unknown expiry', { ...body, expiresIn: 'SOON' }],
    ['an unknown scope', { ...body, scope: 'OTHER' }],
  ])('SHOULD throw ValidationError (400) WHEN the body has %s', async (_label, invalid) => {
    await expect(setup.create(mocks.request, invalid as never)).rejects.toThrow(ValidationError);
    expect(mocks.service.create).not.toHaveBeenCalled();
  });

  it('SHOULD record a CREATE API_TOKEN activity entry with the nested item id', () => {
    const descriptor = Reflect.getMetadata(ACTIVITY_METADATA, ApiTokenController.prototype.create);

    expect(descriptor).toMatchObject({
      action: ActivityAction.CREATE,
      entityType: ActivityEntityType.API_TOKEN,
    });
    expect(descriptor.idFrom({ response: mocks.createdApi })).toBe(mocks.tokenId);
  });
});

describe('delete', () => {
  it('SHOULD answer 204 at DELETE :id AND revoke the token of the JWT user', async () => {
    await expect(setup.delete(mocks.request, mocks.tokenId)).resolves.toBeUndefined();
    expect(mocks.service.revoke).toHaveBeenCalledWith(mocks.userId, mocks.tokenId);
    expect(Reflect.getMetadata(PATH_METADATA, ApiTokenController.prototype.delete)).toBe(':id');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, ApiTokenController.prototype.delete)).toBe(204);
  });

  it('SHOULD record a DELETE API_TOKEN activity entry', () => {
    const descriptor = Reflect.getMetadata(ACTIVITY_METADATA, ApiTokenController.prototype.delete);

    expect(descriptor).toMatchObject({
      action: ActivityAction.DELETE,
      entityType: ActivityEntityType.API_TOKEN,
    });
  });
});

describe('update (spec 166)', () => {
  it('SHOULD answer PATCH :id with the updated item AND record an UPDATE API_TOKEN activity', async () => {
    const result = await setup.update(mocks.request, mocks.tokenId, { name: 'New' } as never);

    expect(mocks.service.update).toHaveBeenCalledWith(mocks.userId, mocks.tokenId, { name: 'New' });
    expect(result).toEqual(mocks.itemApi);
    expect(
      Reflect.getMetadata(ACTIVITY_METADATA, ApiTokenController.prototype.update),
    ).toMatchObject({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.API_TOKEN });
  });

  it('SHOULD refuse an account and a card together', async () => {
    await expect(
      setup.update(mocks.request, mocks.tokenId, {
        defaultAccountId: 'a',
        defaultCreditCardId: 'b',
      } as never),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

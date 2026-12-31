import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { loadReadableRoom, readableOwner, writableOwner } from './index';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

describe('readableOwner', () => {
  it('SHOULD find an owner by id, with or without a type', () => {
    expect(readableOwner(owners, 'user-1')).toBe(owners[0]);
    expect(readableOwner(owners, 'fam-1', OwnerType.FAMILY)).toBe(owners[2]);
  });

  it('SHOULD answer 403 WHEN the owner is unknown or the type differs', () => {
    expect(() => readableOwner(owners, 'nobody')).toThrow(ForbiddenException);
    expect(() => readableOwner(owners, 'fam-1', OwnerType.USER)).toThrow(ForbiddenException);
  });
});

describe('writableOwner', () => {
  it('SHOULD accept a writable owner', () => {
    expect(() => writableOwner(owners, { owner: OwnerType.USER, ownerId: 'user-1' })).not.toThrow();
  });

  it('SHOULD answer 403 for an unknown owner AND refuse an archived family', () => {
    expect(() => writableOwner(owners, { owner: OwnerType.USER, ownerId: 'x' })).toThrow(
      ForbiddenException,
    );
    expect(() => writableOwner(owners, { owner: OwnerType.FAMILY, ownerId: 'fam-old' })).toThrow();
  });
});

describe('loadReadableRoom', () => {
  const room = { id: 'room-1', owner: OwnerType.USER, ownerId: 'user-1' };

  it('SHOULD return the room of a readable owner', async () => {
    const rooms = { findById: jest.fn().mockResolvedValue(room) };

    await expect(loadReadableRoom(rooms as never, owners, 'room-1')).resolves.toBe(room);
  });

  it('SHOULD answer 404 for a missing room AND for a room of an owner the caller cannot read', async () => {
    const missing = { findById: jest.fn().mockResolvedValue(null) };
    const foreign = {
      findById: jest.fn().mockResolvedValue({ ...room, ownerId: 'someone' }),
    };

    await expect(loadReadableRoom(missing as never, owners, 'r')).rejects.toThrow(
      NotFoundException,
    );
    await expect(loadReadableRoom(foreign as never, owners, 'r')).rejects.toThrow(
      NotFoundException,
    );
  });
});

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { attachmentFixture } from '@travel/domain/entity/mocks/attachment.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { toAttachmentOutput, TripAttachmentService } from './trip-attachment.service';

const spies = {
  bytes: jest.fn(),
  commit: jest.fn(),
  delete: jest.fn(),
  discard: jest.fn(),
  families: jest.fn(),
  file: jest.fn(),
  link: jest.fn(),
  list: jest.fn(),
  prepare: jest.fn(),
  removeAfterCommit: jest.fn(),
  rename: jest.fn(),
  reorder: jest.fn(),
};
const env = {
  fileImageMaxSide: 2400,
  fileMaxBytes: 15728640,
  fileOwnerQuotaBytes: 1000,
  fileQuotaWarnPercent: 80,
  tripBookingMaxAttachments: 10,
};
const setup = new TripAttachmentService(
  { execute: spies.list } as never,
  { execute: spies.prepare } as never,
  { execute: spies.commit } as never,
  { execute: spies.rename } as never,
  { execute: spies.reorder } as never,
  { execute: spies.delete } as never,
  { execute: spies.link } as never,
  { execute: spies.file } as never,
  { execute: spies.bytes } as never,
  { execute: spies.families } as never,
  { discard: spies.discard, removeAfterCommit: spies.removeAfterCommit } as never,
  env as never,
);
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: false, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

beforeEach(() => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
});

describe('toAttachmentOutput', () => {
  it('SHOULD omit the null fields AND keep the thumb URL', () => {
    expect(
      toAttachmentOutput({
        ...attachmentFixture({ extension: 'pdf', height: null, uploadedBy: null, width: null }),
        thumbUrl: undefined,
      }),
    ).toEqual({
      contentType: 'image/jpeg',
      createdAt: '2027-01-10T14:02:11.000Z',
      extension: 'pdf',
      id: 'att-1',
      name: 'Recibo bagagem',
      position: 0,
      sizeBytes: 1258291,
    });
    expect(toAttachmentOutput({ ...attachmentFixture(), thumbUrl: '/t' })).toMatchObject({
      height: 1800,
      thumbUrl: '/t',
      uploadedBy: { id: 'user-1', name: 'Ana' },
      width: 2400,
    });
  });
});

describe('TripAttachmentService', () => {
  it('SHOULD list with the limits AND the quota warning of the trip owner', async () => {
    spies.list.mockResolvedValue({
      canWrite: true,
      items: [attachmentFixture()],
      trip: tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    });
    spies.bytes.mockResolvedValue(900);

    const result = await setup.list('user-1', 'book-1');

    expect(spies.bytes).toHaveBeenCalledWith({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
    expect(result).toMatchObject({
      canWrite: true,
      limits: {
        imageMaxSide: 2400,
        maxBytes: 15728640,
        maxPerBooking: 10,
        quota: { limitBytes: 1000, usedBytes: 900, warn: true },
      },
    });
    expect(spies.list).toHaveBeenCalledWith({
      accessibleOwners: owners,
      bookingId: 'book-1',
      userId: 'user-1',
    });
  });

  it('SHOULD prepare AND commit an upload', async () => {
    const prepared = { storageKey: 'k', thumbKey: 'k.thumb.webp' };

    spies.prepare.mockResolvedValue(prepared);
    spies.commit.mockResolvedValue({ item: attachmentFixture(), usedBytes: 100 });

    const result = await setup.upload(
      'user-1',
      'book-1',
      { buffer: Buffer.from('x'), originalname: 'a.pdf' },
      'Nome',
    );

    expect(result.limits.quota.usedBytes).toBe(100);
    expect(spies.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: 'book-1', fileName: 'a.pdf', name: 'Nome' }),
    );
    expect(spies.discard).not.toHaveBeenCalled();
  });

  it('SHOULD delete BOTH keys WHEN the commit is refused AND rethrow', async () => {
    spies.prepare.mockResolvedValue({ storageKey: 'k', thumbKey: 'k.thumb.webp' });
    spies.commit.mockRejectedValue(new Error('quota'));

    await expect(
      setup.upload('user-1', 'book-1', { buffer: Buffer.from('x') }, undefined),
    ).rejects.toThrow('quota');
    expect(spies.discard).toHaveBeenCalledWith(['k', 'k.thumb.webp']);

    spies.prepare.mockResolvedValue({ storageKey: 'p', thumbKey: null });
    await expect(
      setup.upload('user-1', 'book-1', { buffer: Buffer.from('x') }, undefined),
    ).rejects.toThrow('quota');
    expect(spies.discard).toHaveBeenLastCalledWith(['p']);
  });

  it('SHOULD rename, reorder, link AND delete (files removed after the commit)', async () => {
    spies.rename.mockResolvedValue({ after: attachmentFixture({ name: 'Novo' }) });
    spies.link.mockResolvedValue({ expiresAt: new Date('2027-01-01T00:05:00Z'), url: '/u' });
    spies.delete.mockResolvedValue({ storageKeys: ['k'] });

    await expect(setup.rename('user-1', 'att-1', 'Novo')).resolves.toMatchObject({
      item: { name: 'Novo' },
    });
    await setup.reorder('user-1', 'book-1', ['a']);
    await expect(setup.link('user-1', 'att-1', { disposition: 'attachment' })).resolves.toEqual({
      expiresAt: '2027-01-01T00:05:00.000Z',
      url: '/u',
    });
    await setup.delete('user-1', 'att-1');

    expect(spies.reorder).toHaveBeenCalledWith({
      accessibleOwners: owners,
      bookingId: 'book-1',
      ids: ['a'],
    });
    expect(spies.removeAfterCommit).toHaveBeenCalledWith(['k']);
  });

  it('SHOULD open the file with the JWT owners OR with a complete signed link', async () => {
    const query = { disposition: 'inline' as const, variant: 'original' as const };

    await setup.file('user-1', 'att-1', query);
    expect(spies.file).toHaveBeenLastCalledWith(
      expect.objectContaining({ access: { accessibleOwners: owners, mode: 'jwt' } }),
    );

    await setup.file(undefined, 'att-1', { ...query, exp: 5, sig: 's', uid: 'user-9' });
    expect(spies.file).toHaveBeenLastCalledWith(
      expect.objectContaining({ access: { exp: 5, mode: 'signed', sig: 's', userId: 'user-9' } }),
    );
  });

  it('SHOULD treat a sig without exp or uid as an invalid signed link, never as JWT', async () => {
    await setup.file(undefined, 'att-1', { disposition: 'inline', sig: 's', variant: 'original' });

    expect(spies.file).toHaveBeenCalledWith(
      expect.objectContaining({ access: expect.objectContaining({ exp: 0, mode: 'signed' }) }),
    );
  });
});

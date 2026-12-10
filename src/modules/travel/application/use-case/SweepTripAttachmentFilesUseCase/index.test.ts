import { attachmentRepositorySpies } from '@travel/domain/entity/mocks/attachment.fixture';

import { SweepTripAttachmentFilesUseCase } from './index';

const attachments = attachmentRepositorySpies();
const storage = { delete: jest.fn(), list: jest.fn() };
const setup = new SweepTripAttachmentFilesUseCase(
  storage as never,
  attachments as never,
  { fileSweepGraceMinutes: 60 } as never,
);
const now = new Date('2027-01-01T12:00:00Z');

function files(entries: [string, string][]) {
  storage.list.mockReturnValue(
    (async function* () {
      for (const [key, modified] of entries) {
        yield { key, modifiedAt: new Date(modified), size: 1 };
      }
    })(),
  );
}

beforeEach(() => jest.clearAllMocks());

describe('SweepTripAttachmentFilesUseCase', () => {
  it('SHOULD delete the old keys without a row AND keep the referenced and the young ones', async () => {
    files([
      ['travel/bookings/2027/01/orphan', '2027-01-01T10:00:00Z'],
      ['travel/bookings/2027/01/kept', '2027-01-01T10:00:00Z'],
      ['travel/bookings/2027/01/young', '2027-01-01T11:30:00Z'],
    ]);
    attachments.findExistingStorageKeys.mockResolvedValue(
      new Set(['travel/bookings/2027/01/kept']),
    );

    await expect(setup.execute(now)).resolves.toEqual({ deleted: 1 });

    expect(storage.delete).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith('travel/bookings/2027/01/orphan');
    expect(attachments.findExistingStorageKeys).toHaveBeenCalledWith([
      'travel/bookings/2027/01/orphan',
      'travel/bookings/2027/01/kept',
    ]);
  });

  it('SHOULD read the existing keys in batches of 1,000 AND do nothing for an empty storage', async () => {
    files(
      Array.from({ length: 2300 }, (_, index) => [
        `travel/bookings/2027/01/k${index}`,
        '2027-01-01T08:00:00Z',
      ]) as [string, string][],
    );
    attachments.findExistingStorageKeys.mockResolvedValue(new Set());

    await expect(setup.execute(now)).resolves.toEqual({ deleted: 2300 });
    expect(attachments.findExistingStorageKeys).toHaveBeenCalledTimes(3);

    jest.clearAllMocks();
    files([]);
    await expect(setup.execute(now)).resolves.toEqual({ deleted: 0 });
    expect(attachments.findExistingStorageKeys).not.toHaveBeenCalled();
  });
});

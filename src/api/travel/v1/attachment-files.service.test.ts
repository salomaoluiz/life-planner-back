import { AttachmentFilesService, REMOVE_DELAYS_MS } from './attachment-files.service';

const remove = { execute: jest.fn() };
const storage = { delete: jest.fn() };
const logger = { log: jest.fn() };
const database = { runDetached: jest.fn(async (work: () => Promise<unknown>) => work()) };
const setup = new AttachmentFilesService(
  remove as never,
  storage as never,
  logger as never,
  database as never,
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  remove.execute.mockResolvedValue(1);
  database.runDetached.mockImplementation(async (work: () => Promise<unknown>) => work());
});
afterEach(() => jest.useRealTimers());

describe('AttachmentFilesService', () => {
  it('SHOULD delete the keys of a row that never existed AND log a failing delete', async () => {
    storage.delete.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('perm'));

    await setup.discard(['a', 'b']);

    expect(storage.delete).toHaveBeenCalledTimes(2);
    expect(logger.log).toHaveBeenCalledTimes(1);
  });

  it('SHOULD look for orphans after each delay AND ignore an empty list', async () => {
    setup.removeAfterCommit([]);
    setup.removeAfterCommit(['a']);

    expect(remove.execute).not.toHaveBeenCalled();

    for (const delay of REMOVE_DELAYS_MS) {
      jest.advanceTimersByTime(delay);
    }

    expect(remove.execute).toHaveBeenCalledTimes(REMOVE_DELAYS_MS.length);
    expect(remove.execute).toHaveBeenCalledWith({ keys: ['a'] });
  });

  it('SHOULD log only the last failed attempt', async () => {
    remove.execute.mockRejectedValue(new Error('disk'));
    setup.removeAfterCommit(['a']);

    for (const delay of REMOVE_DELAYS_MS) {
      jest.advanceTimersByTime(delay);
    }

    for (let tick = 0; tick < 5; tick += 1) {
      await Promise.resolve();
    }

    expect(logger.log).toHaveBeenCalledTimes(1);
  });
});

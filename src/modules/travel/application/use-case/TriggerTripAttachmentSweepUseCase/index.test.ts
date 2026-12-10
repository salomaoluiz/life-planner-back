import { TriggerTripAttachmentSweepUseCase } from './index';

const sweep = { execute: jest.fn() };
const logger = { log: jest.fn() };
const setup = new TriggerTripAttachmentSweepUseCase(sweep as never, logger as never);

beforeEach(() => jest.clearAllMocks());

describe('TriggerTripAttachmentSweepUseCase', () => {
  it('SHOULD start the sweep without waiting for it', async () => {
    sweep.execute.mockReturnValue(new Promise(() => undefined));

    await expect(setup.execute()).resolves.toBeUndefined();
    expect(sweep.execute).toHaveBeenCalledTimes(1);
  });

  it('SHOULD log AND not throw WHEN the run fails', async () => {
    sweep.execute.mockRejectedValue(new Error('disk'));

    await setup.execute();
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.log).toHaveBeenCalledWith(
      'warn',
      expect.any(String),
      expect.objectContaining({ message: 'disk' }),
    );
  });
});

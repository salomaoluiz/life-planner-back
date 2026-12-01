import { trackedCall, withCallReporter } from './call-reporter';

describe('call reporter', () => {
  it('SHOULD report a success AND return the result', async () => {
    const reports: unknown[] = [];

    const result = await withCallReporter(
      (report) => reports.push(report),
      async () => trackedCall('YAHOO', async () => 'ok'),
    );

    expect(result).toBe('ok');
    expect(reports).toEqual([{ provider: 'YAHOO' }]);
  });

  it('SHOULD report the error code AND rethrow the original error', async () => {
    const reports: unknown[] = [];
    const failure = { response: { status: 429 } };

    await expect(
      withCallReporter(
        (report) => reports.push(report),
        async () =>
          trackedCall('BRAPI', async () => {
            throw failure;
          }),
      ),
    ).rejects.toBe(failure);

    expect(reports).toEqual([{ errorCode: 'LIMIT', provider: 'BRAPI' }]);
  });

  it('SHOULD do nothing WHEN no run owns the call', async () => {
    expect(await trackedCall('B3', async () => 1)).toBe(1);
  });
});

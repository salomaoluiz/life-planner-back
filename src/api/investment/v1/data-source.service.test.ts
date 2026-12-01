import { setup, spies } from './data-source.service.mocks';

const at = new Date('2026-11-30T14:02:00Z');
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
];

describe('DataSourceService.get', () => {
  it('SHOULD resolve the owners of the caller AND serialize the instants', async () => {
    spies.get.mockResolvedValue({
      kinds: [
        { chain: ['YAHOO'], kind: 'FX', lastAnsweredAt: at, lastProvider: 'YAHOO', market: 'FX' },
        { chain: ['PTAX'], kind: 'FX', lastAnsweredAt: null, lastProvider: null, market: 'B3' },
      ],
      month: '2026-11',
      providers: [{ lastErrorAt: null, lastSuccessAt: at, provider: 'YAHOO' }],
      resetsOn: '2026-12-01',
    });

    const output = await setup.get('user-1');

    expect(spies.get).toHaveBeenCalledWith({ accessibleOwners: owners });
    expect(output.kinds[0].lastAnsweredAt).toBe(at.toISOString());
    expect(output.kinds[1].lastAnsweredAt).toBeNull();
    expect(output.providers[0]).toMatchObject({
      lastErrorAt: null,
      lastSuccessAt: at.toISOString(),
    });
  });
});

describe('DataSourceService.test', () => {
  it('SHOULD pass the user, the provider AND the owners', async () => {
    spies.test.mockResolvedValue({ error: null, latencyMs: 4, ok: true });

    expect(await setup.test('user-1', 'YAHOO' as never)).toEqual({
      error: null,
      latencyMs: 4,
      ok: true,
    });
    expect(spies.test).toHaveBeenCalledWith({
      accessibleOwners: owners,
      provider: 'YAHOO',
      userId: 'user-1',
    });
  });
});

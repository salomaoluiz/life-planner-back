import { TripGeoInterceptor } from '@api/travel/v1/trip-geo.interceptor';
import { lastValueFrom, valueStream } from '@shared/infra/http/request-context';

const tripService = { withResolvedGeo: jest.fn() };
const setup = new TripGeoInterceptor(tripService as never);

function context(headers: Record<string, string>, query: Record<string, string>) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers, query, user: { id: 'user-1' } }),
    }),
  } as never;
}

beforeEach(() => jest.resetAllMocks());

describe('TripGeoInterceptor', () => {
  it('SHOULD resolve the geo AFTER the handler answered, in the language and day of the request', async () => {
    const handled = { item: { id: 'trip-1' } };
    const resolved = { item: { id: 'trip-1', resolved: true } };

    tripService.withResolvedGeo.mockResolvedValue(resolved);

    const result = await lastValueFrom(
      setup.intercept(context({ 'accept-language': 'pt-BR' }, { today: '2027-04-12' }), {
        handle: () => valueStream(handled),
      }),
    );

    expect(result).toBe(resolved);
    expect(tripService.withResolvedGeo).toHaveBeenCalledWith('user-1', handled, 'pt', '2027-04-12');
  });
});

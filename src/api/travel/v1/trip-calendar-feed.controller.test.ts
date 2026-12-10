import { HttpStatus, StreamableFile } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { stripSuffix, TripCalendarFeedController } from './trip-calendar-feed.controller';
import { TripCalendarService } from './trip-calendar.service';

const service = { publicFeed: jest.fn() };
let setup: TripCalendarFeedController;

function response() {
  return { set: jest.fn(), status: jest.fn() };
}

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [TripCalendarFeedController],
    providers: [{ provide: TripCalendarService, useValue: service }],
  }).compile();

  setup = module.get(TripCalendarFeedController);
});

describe('stripSuffix', () => {
  it('SHOULD remove .ics AND give an empty token without it', () => {
    expect(stripSuffix('abc.def.ics')).toBe('abc.def');
    expect(stripSuffix('abc.def')).toBe('');
  });
});

describe('TripCalendarFeedController', () => {
  it('SHOULD serve the file inline with the ETag and noindex', async () => {
    const res = response();

    service.publicFeed.mockResolvedValue({
      etag: '"e"',
      file: { body: 'BEGIN:VCALENDAR', filename: 'lisboa.ics' },
      kind: 'ok',
    });

    const result = await setup.feed(res as never, 'tok.sig.ics', '"x"');

    expect(result).toBeInstanceOf(StreamableFile);
    expect(service.publicFeed).toHaveBeenCalledWith('tok.sig', '"x"');
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({ 'Cache-Control': 'private, no-cache', 'X-Robots-Tag': 'noindex' }),
    );
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Content-Disposition': expect.stringContaining('inline; filename="lisboa.ics"'),
        ETag: '"e"',
      }),
    );
  });

  it.each([
    [{ kind: 'notFound' }, HttpStatus.NOT_FOUND],
    [{ etag: '"e"', kind: 'notModified' }, HttpStatus.NOT_MODIFIED],
    [{ kind: 'limited', retryAfter: 30 }, HttpStatus.TOO_MANY_REQUESTS],
  ])('SHOULD answer %p with %p AND an empty body', async (result, status) => {
    const res = response();

    service.publicFeed.mockResolvedValue(result);

    await expect(setup.feed(res as never, 'tok.sig.ics')).resolves.toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(status);
  });

  it('SHOULD send Retry-After WHEN limited', async () => {
    const res = response();

    service.publicFeed.mockResolvedValue({ kind: 'limited', retryAfter: 30 });
    await setup.feed(res as never, 'tok.sig.ics');

    expect(res.set).toHaveBeenCalledWith('Retry-After', '30');
  });
});

import { Controller, Get, Headers, HttpStatus, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

import { contentDisposition } from '@api/travel/v1/trip-attachment.controller';
import { TripCalendarService } from '@api/travel/v1/trip-calendar.service';
import { Public } from '@shared/infra/http/decorators/Public';
import { HttpResponse } from '@shared/infra/http/request-context';

// `<feedId>.<sig>.ics` -> `<feedId>.<sig>`; anything without the suffix is not a link.
export function stripSuffix(file: string): string {
  return file.endsWith('.ics') ? file.slice(0, -4) : '';
}

// Spec 153 FR 11: the public calendar feed. No JWT: the token is the proof. Every failure answers 404 with no body.
// Registered before the generic travel controllers; Express answers HEAD through the same handler.
@ApiExcludeController()
@Controller({
  path: 'travel/calendar',
  version: '1',
})
export class TripCalendarFeedController {
  constructor(private readonly tripCalendarService: TripCalendarService) {}

  @Get(':file')
  @Public()
  async feed(
    @Res({ passthrough: true }) response: HttpResponse,
    @Param('file') file: string,
    @Headers('if-none-match') ifNoneMatch?: string,
  ) {
    const result = await this.tripCalendarService.publicFeed(stripSuffix(file), ifNoneMatch);

    response.set({ 'Cache-Control': 'private, no-cache', 'X-Robots-Tag': 'noindex' });

    switch (result.kind) {
      case 'limited':
        response.set('Retry-After', String(result.retryAfter));
        response.status(HttpStatus.TOO_MANY_REQUESTS);

        return undefined;
      case 'notFound':
        response.status(HttpStatus.NOT_FOUND);

        return undefined;
      case 'notModified':
        response.set('ETag', result.etag);
        response.status(HttpStatus.NOT_MODIFIED);

        return undefined;
      case 'ok':
        response.set({
          'Content-Disposition': contentDisposition(
            'inline',
            result.file.filename.replace(/\.ics$/, ''),
            'ics',
          ),
          ETag: result.etag,
        });

        return new StreamableFile(Buffer.from(result.file.body), {
          type: 'text/calendar; charset=utf-8',
        });
    }
  }
}

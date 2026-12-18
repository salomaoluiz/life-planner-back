import {
  applyDecorators,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';

import { buildDataEtag, hashText, matchesEtag } from '@finance/domain/service/DataEtag';
import { NotModifiedException } from '@shared/infra/http/not-modified';
import { HttpRequest, HttpResponse, mapStream } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';

type InboxRequest = HttpRequest & JwtPayload;

function queryOf(originalUrl: string): string {
  const index = originalUrl.indexOf('?');

  return index === -1 ? '' : originalUrl.slice(index + 1);
}

// Spec 165 section 11: the inbox GETs answer their own ETag (not the finance list versions), computed from what the
// answer holds: any inbox write (open, discard, restore, record, cleanup) changes the payload and therefore the ETag,
// while other finance writes never invalidate an inbox read. Comparing the payload validator after the single read
// keeps both the first answer and a 304 within the three-query budget (auth, owners, inbox read).
@Injectable()
export class InboxEtagInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<InboxRequest>();

    if (request.method !== 'GET') {
      return next.handle();
    }

    return mapStream(next, (data: unknown) => {
      const response = http.getResponse<HttpResponse>();
      const payloadHash = Number.parseInt(hashText(JSON.stringify(data ?? null)).slice(0, 8), 36);
      const etag = buildDataEtag({
        day: new Date().toISOString().slice(0, 10),
        owners: [],
        path: request.path,
        query: queryOf(request.originalUrl),
        userId: request.user.id,
        versions: [payloadHash],
      });

      response.setHeader('ETag', etag);
      response.setHeader('X-Data-Version', String(payloadHash));
      response.setHeader('Cache-Control', 'private, no-cache');

      if (matchesEtag(request.headers['if-none-match'], etag)) {
        throw new NotModifiedException();
      }

      return data;
    });
  }
}

// Class decorator for the inbox controller: it only acts on GET handlers.
export function InboxEtag() {
  return applyDecorators(UseInterceptors(InboxEtagInterceptor));
}

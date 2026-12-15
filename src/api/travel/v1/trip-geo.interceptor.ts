import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';

import { TripItemApiType } from '@api/travel/v1/dto/trip.dto';
import { TripService } from '@api/travel/v1/trip.service';
import { weatherLanguageOf } from '@api/travel/v1/weather-language';
import { fromPromise, HttpRequest, lastValueFrom } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';

// Spec 158 FR 5: runs OUTSIDE the activity recorder of a trip write (declared below it), so the weather lookup happens after
// the transaction committed, never inside it, and the response still waits for it (5 s at most).
@Injectable()
export class TripGeoInterceptor implements NestInterceptor {
  constructor(private readonly tripService: TripService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<HttpRequest & JwtPayload>();
    const language = weatherLanguageOf(request.headers['accept-language'] as string | undefined);
    const today = (request.query as { today?: string } | undefined)?.today;

    return fromPromise(async () => {
      const response = await lastValueFrom(next.handle());

      return this.tripService.withResolvedGeo(
        request.user.id,
        response as TripItemApiType,
        language,
        today,
      );
    });
  }
}

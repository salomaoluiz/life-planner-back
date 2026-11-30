import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export function buildCorsOptions(raw: string): CorsOptions | undefined {
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    return undefined;
  }

  return {
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'sentry-trace',
      'baggage',
      'Idempotency-Key',
      'X-Device-Id',
      // Spec 129: the app revalidates its stored description dictionary itself.
      'If-None-Match',
    ],
    credentials: false,
    exposedHeaders: ['ETag', 'X-Data-Version'],
    maxAge: 86400,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    origin: (origin, callback) => {
      callback(null, !origin || origins.includes(origin));
    },
  };
}

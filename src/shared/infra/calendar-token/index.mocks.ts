import { EnvService } from '@shared/infra/env/env.service';

function envWith(travelCalendarFeedSecret = 'your-calendar-secret-0123456789-abcdef') {
  return { travelCalendarFeedSecret } as unknown as EnvService;
}

export { envWith };

import { EnvService } from '@shared/infra/env/env.service';

function envWith(notificationAckSecret: string | undefined = 'your-ack-secret-0123456789') {
  return { notificationAckSecret } as unknown as EnvService;
}

export { envWith };

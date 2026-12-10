import { EnvService } from '@shared/infra/env/env.service';

function envWith(fileUrlSecret = 'your-file-url-secret-0123456789-abcdef') {
  return { fileUrlSecret } as unknown as EnvService;
}

export { envWith };

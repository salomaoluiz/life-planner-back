import { mkdtemp } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { EnvService } from '@shared/infra/env/env.service';

function storageSpies() {
  return {
    delete: jest.fn(),
    exists: jest.fn(),
    getStream: jest.fn(),
    list: jest.fn(),
    put: jest.fn(),
  };
}
async function tempRoot(): Promise<EnvService> {
  const fileStoragePath = await mkdtemp(join(tmpdir(), 'file-storage-'));

  return { fileStoragePath } as unknown as EnvService;
}

export { storageSpies, tempRoot };

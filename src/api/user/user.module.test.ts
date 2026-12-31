import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTemplatesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutineTemplatesByOwnerUseCase';

import { UserAPIModule } from './user.module';
import { OWNED_RECORDS_PURGES, OwnedRecordsPurgeEntry } from './v1/owned-records-purges';

interface PurgeProvider {
  inject: unknown[];
  provide: string;
  useFactory: (...purges: unknown[]) => OwnedRecordsPurgeEntry[];
}

describe('UserAPIModule purges', () => {
  const providers = Reflect.getMetadata('providers', UserAPIModule) as unknown[];
  const provider = providers.find(
    (entry) => (entry as PurgeProvider).provide === OWNED_RECORDS_PURGES,
  ) as PurgeProvider;

  it('SHOULD purge the routine templates right after the routines (spec 184), each step with its own use case', () => {
    const purges = provider.inject.map((token) => ({ token }));
    const entries = provider.useFactory(...purges);
    const modules = entries.map((entry) => entry.module);

    expect(entries).toHaveLength(provider.inject.length);
    expect(modules.indexOf('routine-templates')).toBe(modules.indexOf('routine') + 1);
    expect(entries.find((entry) => entry.module === 'routine')?.purge).toEqual({
      token: DeleteRoutinesByOwnerUseCase,
    });
    expect(entries.find((entry) => entry.module === 'routine-templates')?.purge).toEqual({
      token: DeleteRoutineTemplatesByOwnerUseCase,
    });
  });
});

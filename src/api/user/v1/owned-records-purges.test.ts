import { OWNED_MODELS_NOT_PURGED, PURGED_MODELS } from './owned-records-purges';

describe('PURGED_MODELS', () => {
  it('SHOULD purge the routines of the owner (tasks and assignees cascade by foreign key, spec 173)', () => {
    expect(PURGED_MODELS.routine).toEqual(['Routine']);
    expect(Object.keys(OWNED_MODELS_NOT_PURGED)).toHaveLength(0);
  });
});

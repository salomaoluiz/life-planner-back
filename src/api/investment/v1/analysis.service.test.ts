import { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AnalysisService } from '@api/investment/v1/analysis.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CopyAnalysisGroupsUseCase } from '@investment/application/use-case/CopyAnalysisGroupsUseCase';
import { CreateAnalysisGroupUseCase } from '@investment/application/use-case/CreateAnalysisGroupUseCase';
import { GetAnalysisGroupsUseCase } from '@investment/application/use-case/GetAnalysisGroupsUseCase';
import { GetAssetAnalysisFormUseCase } from '@investment/application/use-case/GetAssetAnalysisFormUseCase';
import { GetAssetAnalysisHistoryUseCase } from '@investment/application/use-case/GetAssetAnalysisHistoryUseCase';
import { GetAssetAnalysisUseCase } from '@investment/application/use-case/GetAssetAnalysisUseCase';
import { GetMatrixTemplateUseCase } from '@investment/application/use-case/GetMatrixTemplateUseCase';
import { ImportMatrixTemplateUseCase } from '@investment/application/use-case/ImportMatrixTemplateUseCase';
import { ReorderAnalysisGroupsUseCase } from '@investment/application/use-case/ReorderAnalysisGroupsUseCase';
import { SetAssetAnalysisGroupsUseCase } from '@investment/application/use-case/SetAssetAnalysisGroupsUseCase';
import { UpdateAnalysisGroupUseCase } from '@investment/application/use-case/UpdateAnalysisGroupUseCase';
import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';

const spies = {
  analysis: jest.fn(),
  copy: jest.fn(),
  create: jest.fn(),
  families: jest.fn(),
  form: jest.fn(),
  groups: jest.fn(),
  history: jest.fn(),
  importTemplate: jest.fn(),
  reorder: jest.fn(),
  setAssetGroups: jest.fn(),
  template: jest.fn(),
  update: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
];
let setup: AnalysisService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'family-1' }]);

  const module = await Test.createTestingModule({
    providers: [
      AnalysisService,
      provide(GetAnalysisGroupsUseCase, spies.groups),
      provide(CreateAnalysisGroupUseCase, spies.create),
      provide(UpdateAnalysisGroupUseCase, spies.update),
      provide(ReorderAnalysisGroupsUseCase, spies.reorder),
      provide(GetMatrixTemplateUseCase, spies.template),
      provide(ImportMatrixTemplateUseCase, spies.importTemplate),
      provide(CopyAnalysisGroupsUseCase, spies.copy),
      provide(GetAssetAnalysisUseCase, spies.analysis),
      provide(SetAssetAnalysisGroupsUseCase, spies.setAssetGroups),
      provide(GetAssetAnalysisFormUseCase, spies.form),
      provide(GetAssetAnalysisHistoryUseCase, spies.history),
      provide(GetUserFamilyAccessUseCase, spies.families),
    ],
  }).compile();

  setup = module.get(AnalysisService);
});

describe('AnalysisService', () => {
  it('SHOULD list groups for the caller and every family they reach, dates as ISO strings', async () => {
    spies.groups.mockResolvedValue([
      groupFixture({ archivedAt: new Date('2026-12-01T10:00:00Z') }),
    ]);

    const result = await setup.getGroups('user-1', 'user-1', true);

    expect(spies.groups).toHaveBeenCalledWith({
      accessibleOwners: owners,
      includeArchived: true,
      ownerId: 'user-1',
    });
    expect(result.items[0]?.archivedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('SHOULD create, update, copy AND import with the access of the caller', async () => {
    spies.create.mockResolvedValue(groupFixture());
    spies.update.mockResolvedValue({ group: groupFixture(), removedFromAssets: 2 });
    spies.copy.mockResolvedValue([groupFixture()]);
    spies.importTemplate.mockResolvedValue([groupFixture(), groupFixture()]);

    expect((await setup.create('user-1', { name: 'A' })).archivedAt).toBeNull();
    expect((await setup.update('user-1', 'g1', { name: 'B' })).removedFromAssets).toBe(2);
    expect((await setup.copy('user-1', {})).items).toHaveLength(1);
    expect((await setup.importTemplate('user-1', {})).items).toHaveLength(2);
    expect(spies.update).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'g1', name: 'B' });
  });

  it('SHOULD reorder, set the asset groups AND read the template, analysis, form and history', async () => {
    spies.setAssetGroups.mockResolvedValue([groupFixture()]);
    spies.template.mockResolvedValue([]);
    spies.analysis.mockResolvedValue({ latest: null });
    spies.form.mockResolvedValue({ groups: [] });
    spies.history.mockResolvedValue({ rows: [] });

    await setup.reorder('user-1', { ids: [] });
    expect((await setup.setAssetGroups('user-1', 'a1', { groupIds: [] })).groups[0]).toEqual({
      id: 'group-1',
      kind: 'WEIGHTED',
      name: 'Fundamental',
      weight: 1,
    });
    expect(await setup.getTemplate('pt-BR')).toEqual({ items: [] });
    await setup.getAnalysis('user-1', 'a1');
    await setup.getForm('user-1', 'a1');
    await setup.getHistory('user-1', 'a1', { changedOnly: false });

    expect(spies.reorder).toHaveBeenCalledWith({ accessibleOwners: owners, ids: [] });
    expect(spies.template).toHaveBeenCalledWith({ locale: 'pt-BR' });
    expect(spies.history).toHaveBeenCalledWith({
      accessibleOwners: owners,
      changedOnly: false,
      id: 'a1',
    });
  });
});

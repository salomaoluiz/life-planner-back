import { Injectable } from '@nestjs/common';

import {
  AnalysisOutputType,
  AssetGroupsOutputType,
  FormOutputType,
  GroupApiType,
  GroupsOutputType,
  HistoryOutputType,
  TemplateOutputType,
  UpdatedGroupOutputType,
} from '@api/investment/v1/dto/analysis.dto';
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
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

type Body = Record<string, unknown>;

function toGroupOutput(group: AnalysisGroupEntity): GroupApiType {
  return {
    archivedAt: group.archivedAt?.toISOString() ?? null,
    assetCount: group.assetCount,
    classes: group.classes,
    id: group.id,
    kind: group.kind,
    name: group.name,
    position: group.position,
    questions: group.questions,
    weight: group.weight,
  };
}

// Spec 142: the API only validates and aggregates; the rules live in the use cases.
@Injectable()
export class AnalysisService {
  constructor(
    private readonly getAnalysisGroupsUseCase: GetAnalysisGroupsUseCase,
    private readonly createAnalysisGroupUseCase: CreateAnalysisGroupUseCase,
    private readonly updateAnalysisGroupUseCase: UpdateAnalysisGroupUseCase,
    private readonly reorderAnalysisGroupsUseCase: ReorderAnalysisGroupsUseCase,
    private readonly getMatrixTemplateUseCase: GetMatrixTemplateUseCase,
    private readonly importMatrixTemplateUseCase: ImportMatrixTemplateUseCase,
    private readonly copyAnalysisGroupsUseCase: CopyAnalysisGroupsUseCase,
    private readonly getAssetAnalysisUseCase: GetAssetAnalysisUseCase,
    private readonly setAssetAnalysisGroupsUseCase: SetAssetAnalysisGroupsUseCase,
    private readonly getAssetAnalysisFormUseCase: GetAssetAnalysisFormUseCase,
    private readonly getAssetAnalysisHistoryUseCase: GetAssetAnalysisHistoryUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async copy(userId: string, body: Body): Promise<GroupsOutputType> {
    const items = await this.copyAnalysisGroupsUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
    } as never);

    return { items: items.map(toGroupOutput) };
  }

  async create(userId: string, body: Body): Promise<GroupApiType> {
    return toGroupOutput(
      await this.createAnalysisGroupUseCase.execute({
        ...body,
        accessibleOwners: await this.getAccessibleOwners(userId),
      } as never),
    );
  }

  async getAnalysis(userId: string, id: string): Promise<AnalysisOutputType> {
    return this.getAssetAnalysisUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async getForm(userId: string, id: string): Promise<FormOutputType> {
    return this.getAssetAnalysisFormUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async getGroups(
    userId: string,
    ownerId: string,
    includeArchived: boolean,
  ): Promise<GroupsOutputType> {
    const items = await this.getAnalysisGroupsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      includeArchived,
      ownerId,
    });

    return { items: items.map(toGroupOutput) };
  }

  async getHistory(
    userId: string,
    id: string,
    query: { changedOnly: boolean; cursor?: string; groupId?: string },
  ): Promise<HistoryOutputType> {
    return this.getAssetAnalysisHistoryUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async getTemplate(locale: 'en-US' | 'pt-BR'): Promise<TemplateOutputType> {
    return { items: await this.getMatrixTemplateUseCase.execute({ locale }) };
  }

  async importTemplate(userId: string, body: Body): Promise<GroupsOutputType> {
    const items = await this.importMatrixTemplateUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
    } as never);

    return { items: items.map(toGroupOutput) };
  }

  async reorder(userId: string, body: Body): Promise<void> {
    await this.reorderAnalysisGroupsUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
    } as never);
  }

  async setAssetGroups(userId: string, id: string, body: Body): Promise<AssetGroupsOutputType> {
    const groups = await this.setAssetAnalysisGroupsUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    } as never);

    return {
      groups: groups.map((group) => ({
        id: group.id,
        kind: group.kind,
        name: group.name,
        weight: group.weight,
      })),
    };
  }

  async update(userId: string, id: string, body: Body): Promise<UpdatedGroupOutputType> {
    const result = await this.updateAnalysisGroupUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    } as never);

    return { ...toGroupOutput(result.group), removedFromAssets: result.removedFromAssets };
  }

  // Resolved on every request: the caller plus every family they own or joined.
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }
}

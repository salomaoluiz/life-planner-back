import { Inject } from '@nestjs/common';

import { AssetAnalysisInput, AssetAnalysisSchema } from '@investment/application/dto/Analysis';
import { loadReadableAsset } from '@investment/application/service/AnalysisAccess';
import { MatrixGroupResult } from '@investment/domain/entity/AnalysisEntity';
import { AnalysisAnswer, AnalysisGroupKind } from '@investment/domain/enum';
import { IAnalysisRepository, IInvestmentRepository } from '@investment/domain/repository';
import { prefill } from '@investment/domain/service/MatrixPrefill';
import { computeMatrix } from '@investment/domain/service/MatrixScore';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface AnalysisFormResult {
  groups: {
    id: string;
    kind: AnalysisGroupKind;
    name: string;
    questions: {
      hint: null | string;
      id: string;
      previousAnswer: AnalysisAnswer | null;
      text: string;
    }[];
    weight: null | number;
  }[];
  previous: {
    failed: boolean;
    perGroup: MatrixGroupResult[];
    reviewedOn: string;
    reviewId: string;
    score: null | number;
  } | null;
}

// Spec 142 FR 18, 26: the matrix of an asset for the review modal, pre-filled with the latest answers per question. An
// empty `groups` means the review has no matrix block.
export class GetAssetAnalysisFormUseCase implements UseCaseWithParams<
  AssetAnalysisInput,
  AnalysisFormResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository,
  ) {}

  async execute(params: AssetAnalysisInput): Promise<AnalysisFormResult> {
    const input = validate(AssetAnalysisSchema, params);
    const asset = await loadReadableAsset(this.investment, input.accessibleOwners, input.id);
    const groups = await this.analysis.findAssetGroups(asset.id);

    if (groups.length === 0) {
      return { groups: [], previous: null };
    }

    const questionIds = groups.flatMap((group) => group.questions.map((question) => question.id));
    const [latest, [last]] = await Promise.all([
      this.analysis.findLatestAnswers(asset.id, questionIds),
      this.analysis.findMatrixReviews(asset.id, undefined, 1),
    ]);
    const answers = last ? await this.analysis.findAnswers([last.reviewId]) : [];

    return {
      groups: groups.map((group) => ({
        id: group.id,
        kind: group.kind,
        name: group.name,
        questions: prefill(group.questions, latest),
        weight: group.weight,
      })),
      previous: last
        ? {
            failed: last.failed,
            perGroup: computeMatrix(answers).perGroup,
            reviewedOn: last.reviewedOn,
            reviewId: last.reviewId,
            score: last.score,
          }
        : null,
    };
  }
}

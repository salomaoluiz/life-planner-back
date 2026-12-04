import {
  GetMatrixTemplateInput,
  GetMatrixTemplateSchema,
} from '@investment/application/dto/Analysis';
import { getTemplate, TemplateGroup } from '@investment/domain/service/SuggestedMatrixTemplate';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 142 FR 23: the fixed suggested groups in one locale (public data).
export class GetMatrixTemplateUseCase implements UseCaseWithParams<
  GetMatrixTemplateInput,
  TemplateGroup[]
> {
  async execute(params: GetMatrixTemplateInput): Promise<TemplateGroup[]> {
    return getTemplate(validate(GetMatrixTemplateSchema, params).locale);
  }
}

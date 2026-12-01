import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { MergeStockItemsInput, MergeStockItemsSchema } from '@stock/application/dto/Brand';
import { loadItemFor, reloadView } from '@stock/application/service/BrandAccess';
import { assertStockLimits } from '@stock/application/service/StockRules';
import { StockItemView } from '@stock/application/service/StockView';
import { RefreshStockEmbeddingUseCase } from '@stock/application/use-case/RefreshStockEmbeddingUseCase';
import {
  IStockBrandRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';

// Spec 133 FR 33: both items readable and writable, same owner and same unit; the repository merges in ONE
// transaction (the sources are deleted, their brands, lots and history move to the target).
export class MergeStockItemsUseCase implements UseCaseWithParams<
  MergeStockItemsInput,
  StockItemView
> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
    private readonly refreshEmbedding: RefreshStockEmbeddingUseCase,
  ) {}

  async execute(params: MergeStockItemsInput): Promise<StockItemView> {
    const input = validate(MergeStockItemsSchema, params);
    const sourceIds = [...new Set(input.sourceItemIds)].filter((id) => id !== input.targetItemId);

    if (sourceIds.length === 0) {
      throw new UnprocessableEntityException('Choose at least one other item to merge');
    }

    const target = await loadItemFor(
      this.stockRepository,
      input.accessibleOwners,
      input.targetItemId,
      true,
    );
    const sources = await Promise.all(
      sourceIds.map(async (id) =>
        loadItemFor(this.stockRepository, input.accessibleOwners, id, true),
      ),
    );

    if (
      sources.some((source) => source.owner !== target.owner || source.ownerId !== target.ownerId)
    ) {
      throw new UnprocessableEntityException({
        code: 'MERGE_OWNER_MISMATCH',
        message: 'The items belong to different owners',
      });
    }

    if (sources.some((source) => source.unit !== target.unit)) {
      throw new UnprocessableEntityException({
        code: 'MERGE_UNIT_MISMATCH',
        message: 'The items have different units',
      });
    }

    const minQuantity = input.minQuantity === undefined ? undefined : input.minQuantity;
    const idealQuantity = input.idealQuantity === undefined ? undefined : input.idealQuantity;

    assertStockLimits({
      idealQuantity: idealQuantity === undefined ? (target.idealQuantity ?? null) : idealQuantity,
      minQuantity: minQuantity === undefined ? (target.minQuantity ?? null) : minQuantity,
      stockOnly: target.stockOnly,
      unit: target.unit,
    });

    await this.brandRepository.merge({
      idealQuantity,
      minQuantity,
      name: input.name,
      sourceItemIds: sourceIds,
      targetItemId: target.id,
    });

    if (input.name !== undefined) {
      void this.refreshEmbedding.execute({ id: target.id }).catch(() => undefined);
    }

    return reloadView(this.stockRepository, this.catalogRepository, target.id, input.today);
  }
}

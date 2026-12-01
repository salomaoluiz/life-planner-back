import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SplitStockBrandInput, SplitStockBrandSchema } from '@stock/application/dto/Brand';
import { loadItemFor, reloadView } from '@stock/application/service/BrandAccess';
import { StockItemView } from '@stock/application/service/StockView';
import { RefreshStockEmbeddingUseCase } from '@stock/application/use-case/RefreshStockEmbeddingUseCase';
import {
  IStockBrandRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';
import { canRemoveBrand } from '@stock/domain/service/BrandRules';

export interface SplitStockBrandOutput {
  created: StockItemView;
  source: StockItemView;
}

// Spec 133 FR 34: the brand becomes its own item (lots, movements, purchase rows and price history move with it).
export class SplitStockBrandUseCase implements UseCaseWithParams<
  SplitStockBrandInput,
  SplitStockBrandOutput
> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
    private readonly refreshEmbedding: RefreshStockEmbeddingUseCase,
  ) {}

  async execute(params: SplitStockBrandInput): Promise<SplitStockBrandOutput> {
    const input = validate(SplitStockBrandSchema, params);
    const item = await loadItemFor(
      this.stockRepository,
      input.accessibleOwners,
      input.itemId,
      true,
    );
    const brand = item.brands.find((candidate) => candidate.id === input.brandId);

    if (!brand) {
      throw new NotFoundException();
    }

    if (!canRemoveBrand(item.brands, brand.id)) {
      throw new UnprocessableEntityException({
        code: 'LAST_BRAND',
        message: 'The last brand cannot be split',
      });
    }

    const createdId = await this.brandRepository.split({
      brandId: brand.id,
      itemId: item.id,
      name: input.name,
    });

    void this.refreshEmbedding.execute({ id: createdId }).catch(() => undefined);

    return {
      created: await reloadView(
        this.stockRepository,
        this.catalogRepository,
        createdId,
        input.today,
      ),
      source: await reloadView(this.stockRepository, this.catalogRepository, item.id, input.today),
    };
  }
}

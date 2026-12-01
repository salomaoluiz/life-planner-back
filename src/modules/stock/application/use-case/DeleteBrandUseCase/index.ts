import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { DeleteBrandInput, DeleteBrandSchema } from '@stock/application/dto/Brand';
import { loadItemFor, reloadView } from '@stock/application/service/BrandAccess';
import { StockItemView } from '@stock/application/service/StockView';
import {
  IStockBrandRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';
import { canRemoveBrand } from '@stock/domain/service/BrandRules';

// Spec 133 section 7: only a brand that never had a lot is deleted; otherwise 409 `{ lotCount }` and the client archives.
export class DeleteBrandUseCase implements UseCaseWithParams<DeleteBrandInput, StockItemView> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
  ) {}

  async execute(params: DeleteBrandInput): Promise<StockItemView> {
    const input = validate(DeleteBrandSchema, params);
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
        message: 'The last brand cannot be deleted',
      });
    }

    const lotCount = await this.brandRepository.countLots(brand.id);

    if (lotCount > 0) {
      throw new ConflictException({
        code: 'BRAND_HAS_LOTS',
        lotCount,
        message: 'The brand has lots: archive it instead',
      });
    }

    await this.brandRepository.delete(brand.id);

    return reloadView(this.stockRepository, this.catalogRepository, item.id, input.today);
  }
}

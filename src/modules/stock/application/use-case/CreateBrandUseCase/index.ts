import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreateBrandInput, CreateBrandSchema } from '@stock/application/dto/Brand';
import { assertBarcodeFree, normalizeOrThrow } from '@stock/application/service/BarcodeRules';
import { loadItemFor, reloadView } from '@stock/application/service/BrandAccess';
import { StockItemView } from '@stock/application/service/StockView';
import {
  IStockBrandRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';
import { hasDuplicateBrand } from '@stock/domain/service/BrandRules';

// Spec 133 FR 1/20: a brand of an existing item; the code is checked in the owner (409 with item and brand).
export class CreateBrandUseCase implements UseCaseWithParams<CreateBrandInput, StockItemView> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
  ) {}

  async execute(params: CreateBrandInput): Promise<StockItemView> {
    const input = validate(CreateBrandSchema, params);
    const item = await loadItemFor(
      this.stockRepository,
      input.accessibleOwners,
      input.itemId,
      true,
    );

    if (hasDuplicateBrand(item.brands, input)) {
      throw new UnprocessableEntityException({
        code: 'BRAND_DUPLICATE',
        message: 'The item already has a brand with this name and description',
      });
    }

    const barcode = input.barcode === undefined ? undefined : normalizeOrThrow(input.barcode);

    if (barcode) {
      await assertBarcodeFree(this.stockRepository, item, barcode);
    }

    await this.brandRepository.create(item.id, {
      barcode,
      description: input.description,
      estimatedUnitPriceCents: input.estimatedUnitPriceCents,
      name: input.name,
    });

    return reloadView(this.stockRepository, this.catalogRepository, item.id, input.today);
  }
}

import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UpdateBrandInput, UpdateBrandSchema } from '@stock/application/dto/Brand';
import { assertBarcodeFree, normalizeOrThrow } from '@stock/application/service/BarcodeRules';
import { loadItemFor, reloadView } from '@stock/application/service/BrandAccess';
import { StockItemView } from '@stock/application/service/StockView';
import {
  IStockBrandRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';
import { canRemoveBrand, hasDuplicateBrand } from '@stock/domain/service/BrandRules';

// Spec 133 FR 26/27: edit, add/remove barcodes, archive (allowed with stock; the last active brand is not).
export class UpdateBrandUseCase implements UseCaseWithParams<UpdateBrandInput, StockItemView> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
  ) {}

  async execute(params: UpdateBrandInput): Promise<StockItemView> {
    const input = validate(UpdateBrandSchema, params);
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

    if (input.archived === true && !brand.archivedAt && !canRemoveBrand(item.brands, brand.id)) {
      throw new UnprocessableEntityException({
        code: 'LAST_BRAND',
        message: 'The last brand cannot be archived',
      });
    }

    const next = {
      description:
        input.description === undefined ? brand.description : (input.description ?? undefined),
      name: input.name ?? brand.name,
    };

    if (
      (input.name !== undefined || input.description !== undefined) &&
      input.archived !== true &&
      hasDuplicateBrand(item.brands, next, brand.id)
    ) {
      throw new UnprocessableEntityException({
        code: 'BRAND_DUPLICATE',
        message: 'The item already has a brand with this name and description',
      });
    }

    const addBarcodes = (input.addBarcodes ?? []).map((code) => normalizeOrThrow(code));

    for (const code of addBarcodes) {
      await assertBarcodeFree(this.stockRepository, item, code, brand.id);
    }

    await this.brandRepository.update(brand.id, {
      addBarcodes,
      archived: input.archived,
      description: input.description,
      estimatedUnitPriceCents: input.estimatedUnitPriceCents,
      name: input.name,
      notes: input.notes,
      removeBarcodes: input.removeBarcodes,
    });

    return reloadView(this.stockRepository, this.catalogRepository, item.id, input.today);
  }
}

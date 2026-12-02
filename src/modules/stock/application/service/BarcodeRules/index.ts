import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { IStockRepository } from '@stock/domain/repository';
import { normalizeBarcode } from '@stock/domain/service/Barcode';

// Spec 121 FR 1: the stored form of a typed code; 422 `BARCODE_INVALID` when it is not a valid code.
export function normalizeOrThrow(raw: string): string {
  const code = normalizeBarcode(raw);

  if (code === undefined) {
    throw new UnprocessableEntityException({ code: 'BARCODE_INVALID', message: 'Invalid barcode' });
  }

  return code;
}

// Spec 121 FR 2 + spec 133 FR 20: one brand per code and owner; 409 `BARCODE_IN_USE` with the item and the brand that
// hold it.
export async function assertBarcodeFree(
  repository: IStockRepository,
  target: { owner: OwnerType; ownerId: string },
  code: string,
  exceptBrandId?: string,
): Promise<void> {
  const [holder] = (await repository.findByBarcode([target], code)).filter(
    (match) => match.brandId !== exceptBrandId,
  );

  if (holder) {
    const brand = holder.item.brands.find((candidate) => candidate.id === holder.brandId);

    throw new ConflictException({
      brandId: holder.brandId,
      brandName: brand?.name,
      code: 'BARCODE_IN_USE',
      description: holder.item.description,
      itemId: holder.item.id,
      message: 'Barcode already in use',
    });
  }
}

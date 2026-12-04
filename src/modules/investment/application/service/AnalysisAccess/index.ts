import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { AssetEntity } from '@investment/domain/entity/AssetEntity';
import { hasOwnerAccess, OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { IInvestmentRepository } from '@investment/domain/repository';

// 404 for an asset the caller cannot read (never confirm other owners' ids), like 139 and 141.
export async function loadReadableAsset(
  investment: IInvestmentRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<AssetEntity> {
  const asset = await investment.findAssetById(id);

  if (!asset || !hasOwnerAccess(accessibleOwners, asset)) {
    throw new NotFoundException();
  }

  return asset;
}
export function matrixConflict(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}
export function matrixRefusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message });
}

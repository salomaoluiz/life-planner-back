import { ConflictException, NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  PackingTemplateItem,
  TripPackingTemplateEntity,
} from '@travel/domain/entity/TripPackingTemplateEntity';
import { MAX_PACKING_TEMPLATE_ITEMS } from '@travel/domain/enum';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';
import { isQuantityValid } from '@travel/domain/service/PackingQuantity';

// 404 for a template the caller cannot read (never confirm other owners' ids).
export async function loadReadablePackingTemplate(
  templates: ITripPackingTemplateRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripPackingTemplateEntity> {
  const template = await templates.findById(id);

  if (!template || !hasOwnerAccess(accessibleOwners, template)) {
    throw new NotFoundException();
  }

  return template;
}
// FR 17: 1 to 200 items, every quantity fitting its mode.
export function assertPackingTemplateItems(items: PackingTemplateItem[]): void {
  if (items.length === 0) {
    throw tripRefusal('PACKING_TEMPLATE_EMPTY', 'A packing template needs at least one item');
  }
  if (items.length > MAX_PACKING_TEMPLATE_ITEMS) {
    throw tripRefusal('PACKING_TEMPLATE_TOO_LARGE', 'A packing template holds up to 200 items');
  }
  if (!items.every((item) => isQuantityValid(item))) {
    throw tripRefusal(
      'PACKING_TEMPLATE_QUANTITY',
      'A template item quantity does not match its mode',
    );
  }
}
export async function loadWritablePackingTemplate(
  templates: ITripPackingTemplateRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripPackingTemplateEntity> {
  const template = await loadReadablePackingTemplate(templates, accessibleOwners, id);

  ensureOwnerWritable(accessibleOwners, template);

  return template;
}
export function packingTemplateNameInUse(): ConflictException {
  return new ConflictException({
    code: 'PACKING_TEMPLATE_NAME_IN_USE',
    message: 'There is already a packing template with this name',
    statusCode: 409,
  });
}

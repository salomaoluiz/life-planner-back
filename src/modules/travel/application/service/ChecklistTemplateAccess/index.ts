import { ConflictException, NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  TemplateItem,
  TripChecklistTemplateEntity,
} from '@travel/domain/entity/TripChecklistTemplateEntity';
import { MAX_CHECKLIST_TEMPLATE_ITEMS } from '@travel/domain/enum';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';

// 404 for a template the caller cannot read (never confirm other owners' ids).
export async function loadReadableTemplate(
  templates: ITripChecklistTemplateRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripChecklistTemplateEntity> {
  const template = await templates.findById(id);

  if (!template || !hasOwnerAccess(accessibleOwners, template)) {
    throw new NotFoundException();
  }

  return template;
}

// FR 12: a family's templates are written by any member; an archived family's are read only (422).
export function assertTemplateItems(items: TemplateItem[]): void {
  if (items.length === 0) {
    throw tripRefusal('CHECKLIST_TEMPLATE_EMPTY', 'A template needs at least one item');
  }
  if (items.length > MAX_CHECKLIST_TEMPLATE_ITEMS) {
    throw tripRefusal('CHECKLIST_TEMPLATE_TOO_LARGE', 'A template holds up to 100 items');
  }
}
export async function loadWritableTemplate(
  templates: ITripChecklistTemplateRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripChecklistTemplateEntity> {
  const template = await loadReadableTemplate(templates, accessibleOwners, id);

  ensureOwnerWritable(accessibleOwners, template);

  return template;
}
export function templateNameInUse(): ConflictException {
  return new ConflictException({
    code: 'CHECKLIST_TEMPLATE_NAME_IN_USE',
    message: 'There is already a template with this name',
    statusCode: 409,
  });
}

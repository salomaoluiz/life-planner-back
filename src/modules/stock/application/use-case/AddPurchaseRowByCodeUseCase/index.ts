import { BadRequestException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IOpenFoodFacts } from '@shared/infra/open-food-facts';
import { uuidV4 } from '@shared/infra/uuid';
import { validate } from '@shared/infra/validation';
import {
  AddPurchaseRowByCodeInput,
  AddPurchaseRowByCodeSchema,
} from '@stock/application/dto/Purchase';
import {
  ensureRowsWritable,
  loadWritablePurchase,
} from '@stock/application/service/PurchaseAccess';
import { PurchaseRowView, toPurchaseRowView } from '@stock/application/service/PurchaseView';
import { SuggestStockItemsUseCase } from '@stock/application/use-case/SuggestStockItemsUseCase';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import { IPurchaseRepository, IStockRepository } from '@stock/domain/repository';
import { normalizeBarcode } from '@stock/domain/service/Barcode';
import { mapOpenFoodFacts } from '@stock/domain/service/OpenFoodFactsMapping';

export interface AddPurchaseRowByCodeOutput {
  // Spec 136: the code was already in the cart and its row took +1.
  rescanned: boolean;
  row: PurchaseRowView;
  // Spec 133 FR 22: for an unknown code, up to 3 items of the owner that could be its generic item.
  similarItems?: { description: string; id: string; unit: StockUnits }[];
  source: ByCodeSource;
}
export type ByCodeSource = 'ITEM' | 'NONE' | 'OPEN_FOOD_FACTS';

// Spec 121 FR 25: the owner's item with the code, else an outside-the-list text row named by Open Food Facts
// (no AI call in the cart: it must stay fast and cheap), else a placeholder row for the user to rename.
export class AddPurchaseRowByCodeUseCase implements UseCaseWithParams<
  AddPurchaseRowByCodeInput,
  AddPurchaseRowByCodeOutput
> {
  constructor(
    @Inject('IPurchaseRepository')
    private readonly purchaseRepository: IPurchaseRepository,
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
    @Inject('IOpenFoodFacts')
    private readonly openFoodFacts: IOpenFoodFacts,
    private readonly suggestItems: SuggestStockItemsUseCase,
  ) {}

  async execute(params: AddPurchaseRowByCodeInput): Promise<AddPurchaseRowByCodeOutput> {
    const input = validate(AddPurchaseRowByCodeSchema, params);
    const code = normalizeBarcode(input.code);

    if (code === undefined) {
      throw new BadRequestException('Invalid barcode');
    }

    const purchase = await loadWritablePurchase(
      this.purchaseRepository,
      input.accessibleOwners,
      input.purchaseId,
    );

    ensureRowsWritable(purchase, input.userId, new Date());

    const rowId = input.rowId ?? uuidV4();
    const [holder] = await this.stockRepository.findByBarcode(
      [{ owner: purchase.owner, ownerId: purchase.ownerId }],
      code,
    );
    const common = {
      clientId: input.clientId,
      purchaseId: purchase.id,
      rowId,
      userId: input.userId,
    };

    if (holder) {
      const { merged, row } = await this.purchaseRepository.upsertRow({
        ...common,
        brandId: holder.brandId,
        itemId: holder.item.id,
        quantity: holder.item.unit === StockUnits.UNIT ? 1 : undefined,
      });

      return { rescanned: merged, row: toPurchaseRowView(row, new Map()), source: 'ITEM' };
    }

    // Spec 136 FR 12: a row without item that already holds the code takes the +1 and Open Food Facts is not asked again.
    const twin = (await this.purchaseRepository.findRows([purchase.id])).find(
      (row) => row.barcode === code && !row.itemId && row.state === 'IN_CART',
    );

    if (twin) {
      const { merged, row } = await this.purchaseRepository.upsertRow({
        ...common,
        barcode: code,
        quantity: twin.unit === undefined || twin.unit === StockUnits.UNIT ? 1 : undefined,
      });

      return {
        rescanned: merged,
        row: toPurchaseRowView(row, new Map()),
        source: twin.description === `Produto ${code}` ? 'NONE' : 'OPEN_FOOD_FACTS',
      };
    }

    const product = await this.openFoodFacts.getProduct(code);
    const fields = product ? mapOpenFoodFacts(product) : {};
    const unit = fields.unit ?? StockUnits.UNIT;
    const { merged, row } = await this.purchaseRepository.upsertRow({
      ...common,
      barcode: code,
      description: fields.description ?? `Produto ${code}`,
      quantity: unit === StockUnits.UNIT ? 1 : undefined,
      unit,
    });

    const similar = fields.description
      ? await this.suggestItems.execute({
          accessibleOwners: input.accessibleOwners,
          owner: purchase.owner,
          ownerId: purchase.ownerId,
          q: fields.description,
        })
      : [];

    return {
      rescanned: merged,
      row: toPurchaseRowView(row, new Map()),
      similarItems: similar
        .filter((item) => item.unit === unit)
        .slice(0, 3)
        .map(({ description, id, unit: itemUnit }) => ({ description, id, unit: itemUnit })),
      source: fields.description ? 'OPEN_FOOD_FACTS' : 'NONE',
    };
  }
}

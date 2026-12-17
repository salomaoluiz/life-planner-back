import { ReinvestmentPreview } from '@finance/application/dto/Reinvestment';
import { IReinvestmentTotalsSource } from '@finance/domain/repository';
import { ceil50 } from '@finance/domain/service/ReinvestmentMath';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 165 FR 10/11: preview "This month: R$ 280,00 received -> R$ 300,00". With no totals source bound it is zero.
export async function loadReinvestmentPreview(
  source: IReinvestmentTotalsSource | undefined,
  params: { month: string; owner: OwnerType; ownerId: string },
): Promise<ReinvestmentPreview> {
  const total = source
    ? (
        await source.getTotals({
          months: [params.month],
          owner: params.owner,
          ownerId: params.ownerId,
        })
      ).find((item) => item.month === params.month)
    : undefined;
  const receivedCents = total?.totalCents ?? 0;

  return {
    amountCents: ceil50(receivedCents),
    missingFxCount: total?.missingFxCount ?? 0,
    month: params.month,
    receivedCents,
  };
}

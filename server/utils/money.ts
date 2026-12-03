/**
 * Integer-paise financial calculation helpers (₹1 = 100 paise).
 * Zero floating-point arithmetic is used on monetary balances or distributions.
 */

export interface HoldingInput {
  investorId: string;
  investorName?: string;
  investorEmail?: string;
  units: number;
  investedAmount: number; // paise
}

export interface PayoutShareItem {
  investorId: string;
  investorName?: string;
  investorEmail?: string;
  units: number;
  investedAmount: number;
  ownershipPct: number;
  amount: number; // paise
  roiPct: number;
}

export interface PayoutPreviewResult {
  salePrice: number;
  platformFeePct: number;
  platformFee: number;
  distributable: number;
  totalUnits: number;
  remainderAssigned: number;
  items: PayoutShareItem[];
}

export function assertPositiveInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${fieldName} must be a positive safe integer in paise`);
  }
}

export function computeUnitPrice(valuationPaise: number, totalUnits: number): number {
  if (!Number.isSafeInteger(valuationPaise) || valuationPaise <= 0) {
    throw new Error('Valuation must be a positive integer in paise');
  }
  if (!Number.isSafeInteger(totalUnits) || totalUnits <= 0) {
    throw new Error('Total units must be a positive integer');
  }
  if (valuationPaise % totalUnits !== 0) {
    throw new Error('Total units must divide valuation into an exact whole paise unit price');
  }
  const unitPrice = valuationPaise / totalUnits;
  if (unitPrice % 100 !== 0) {
    throw new Error('Unit price must be a whole rupee amount (divisible by 100 paise)');
  }
  return unitPrice;
}

/**
 * Pure payout computation using BigInt integer division.
 * Floors each investor share and assigns any rounding remainder to the largest holder
 * so that sum(items.amount) === distributable exactly.
 */
export function calculatePayoutDistribution(
  salePricePaise: number,
  platformFeePct: number,
  totalUnits: number,
  holdings: HoldingInput[]
): PayoutPreviewResult {
  assertPositiveInteger(salePricePaise, 'salePrice');
  if (totalUnits <= 0 || !Number.isSafeInteger(totalUnits)) {
    throw new Error('totalUnits must be a positive integer');
  }

  // Support fractional percentages like 2.5% by scaling to basis points (1% = 100 bps)
  const feeBps = BigInt(Math.round(platformFeePct * 100));
  const saleBig = BigInt(salePricePaise);
  const platformFeeBig = (saleBig * feeBps) / 10000n;
  const distributableBig = saleBig - platformFeeBig;
  const totalUnitsBig = BigInt(totalUnits);

  const rawItems = holdings.map((h) => {
    const unitsBig = BigInt(h.units);
    const shareBig = (distributableBig * unitsBig) / totalUnitsBig;
    return {
      ...h,
      amountBig: shareBig,
    };
  });

  const sumSharesBig = rawItems.reduce((acc, item) => acc + item.amountBig, 0n);
  const remainderBig = distributableBig - sumSharesBig;

  // Assign remainder paise to the largest unit holder (deterministic tie-break by investorId)
  if (remainderBig !== 0n && rawItems.length > 0) {
    let largestIdx = 0;
    for (let i = 1; i < rawItems.length; i++) {
      if (
        rawItems[i].units > rawItems[largestIdx].units ||
        (rawItems[i].units === rawItems[largestIdx].units &&
          rawItems[i].investorId < rawItems[largestIdx].investorId)
      ) {
        largestIdx = i;
      }
    }
    rawItems[largestIdx].amountBig += remainderBig;
  }

  const finalSumBig = rawItems.reduce((acc, item) => acc + item.amountBig, 0n);
  if (rawItems.length > 0 && finalSumBig !== distributableBig) {
    throw new Error('Invariant violation: payout sum does not match distributable amount');
  }

  const items: PayoutShareItem[] = rawItems.map((item) => {
    const amount = Number(item.amountBig);
    const ownershipPct = Number(((item.units / totalUnits) * 100).toFixed(4));
    const roiPct =
      item.investedAmount > 0
        ? Number((((amount - item.investedAmount) / item.investedAmount) * 100).toFixed(2))
        : 0;
    return {
      investorId: item.investorId,
      investorName: item.investorName,
      investorEmail: item.investorEmail,
      units: item.units,
      investedAmount: item.investedAmount,
      ownershipPct,
      amount,
      roiPct,
    };
  });

  return {
    salePrice: salePricePaise,
    platformFeePct,
    platformFee: Number(platformFeeBig),
    distributable: Number(distributableBig),
    totalUnits,
    remainderAssigned: Number(remainderBig),
    items,
  };
}

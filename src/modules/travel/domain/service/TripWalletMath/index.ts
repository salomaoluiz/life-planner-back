// Spec 162 FR 31: every arithmetic rule of the trip wallets. Pure: money in minor units (BRL cents, currency minor
// units), rates as decimal strings with 6 places, `factor` = minor units per whole unit of the trip currency (100 USD,
// 1 JPY). Rounding is half up, except `perMonth` (up to a whole unit).
const RATE_DIGITS = 6;
const RATE_SCALE = 10n ** BigInt(RATE_DIGITS);
const CENTS = 100n;

export interface ExchangeBack {
  brlReceived: number;
  fee: number;
  foreign: number;
  walletAccountId: string;
}
export interface PlanProgress {
  bought: number;
  finished: boolean;
  left: number;
  monthsLeft: number;
  perMonth: number;
  target: number;
}
export interface PlanProgressInput {
  bought: number;
  factor: number;
  plan: number;
  startDate: string;
  today: string;
}
export interface WalletBalance {
  average: null | string;
  balance: number;
}
export interface WalletCostInput {
  opening: null | WalletOpening;
  purchases: WalletPurchase[];
}
export interface WalletOpening {
  amount: number;
  rate: string;
}
export interface WalletPurchase {
  // BRL cents paid with the fee, and the foreign minor units received.
  brl: number;
  foreign: number;
}

function formatRate(scaled: bigint): string {
  const fraction = (scaled % RATE_SCALE).toString().padStart(RATE_DIGITS, '0');

  return `${scaled / RATE_SCALE}.${fraction}`;
}
function roundDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}
function scaledRate(rate: string): bigint {
  const [integer, fraction = ''] = rate.split('.');

  return (
    BigInt(integer) * RATE_SCALE + BigInt(fraction.slice(0, RATE_DIGITS).padEnd(RATE_DIGITS, '0'))
  );
}
// BRL cents of `amount` minor units at `rate` (a scaled rate), half up.
function brlOf(amount: number, rate: bigint, factor: number): number {
  return Number(roundDiv(BigInt(amount) * rate * CENTS, BigInt(factor) * RATE_SCALE));
}
function monthIndex(date: string): number {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
}

// (opening × opening rate + Σ BRL cost) ÷ (opening + Σ foreign), 6 places; null when nothing was received.
export function averageCost(wallet: WalletCostInput, factor: number): null | string {
  return tripAverage([wallet], factor);
}
export function tripAverage(wallets: WalletCostInput[], factor: number): null | string {
  let numerator = 0n;
  let foreign = 0n;

  for (const wallet of wallets) {
    if (wallet.opening && wallet.opening.amount > 0) {
      numerator += BigInt(wallet.opening.amount) * scaledRate(wallet.opening.rate) * CENTS;
      foreign += BigInt(wallet.opening.amount);
    }

    for (const purchase of wallet.purchases) {
      if (purchase.foreign <= 0) {
        continue;
      }

      numerator += BigInt(purchase.brl) * BigInt(factor) * RATE_SCALE;
      foreign += BigInt(purchase.foreign);
    }
  }

  if (foreign === 0n) {
    return null;
  }

  return formatRate(roundDiv(numerator, foreign * CENTS));
}
// (paid + fee) ÷ received of one purchase; `paid` here does not include the fee.
export function purchaseRate(
  paid: number,
  fee: number,
  received: number,
  factor: number,
): null | string {
  if (received <= 0) {
    return null;
  }

  return tripAverage(
    [{ opening: null, purchases: [{ brl: paid + fee, foreign: received }] }],
    factor,
  );
}
// Basis points of (average − today) ÷ today; negative = bought below today's rate.
export function diffBp(average: null | string, today: null | string): null | number {
  if (!average || !today) {
    return null;
  }

  const base = scaledRate(today);

  if (base === 0n) {
    return null;
  }

  const delta = scaledRate(average) - base;
  const bp = roundDiv((delta < 0n ? -delta : delta) * 10000n, base);

  return Number(delta < 0n ? -bp : bp);
}
// FR 16: left, calendar months to the month before the start (at least 1) and the per month amount rounded up to a
// whole unit.
export function planProgress(input: PlanProgressInput): PlanProgress {
  const left = Math.max(0, input.plan - input.bought);
  const monthsLeft = Math.max(1, monthIndex(input.startDate) - monthIndex(input.today));
  const perMonth = Math.ceil(left / monthsLeft / input.factor) * input.factor;

  return {
    bought: input.bought,
    finished: input.today >= input.startDate,
    left,
    monthsLeft,
    perMonth,
    target: input.plan,
  };
}
// FR 21: balance (paid ledger) minus what the traveler counted.
export function countDifference(
  balance: number,
  counted: number,
): { aboveBalance: boolean; difference: number } {
  return { aboveBalance: counted > balance, difference: balance - counted };
}
// FR 24: the balances and their value at each wallet's average cost (a wallet without average counts zero reais).
export function heldValue(
  wallets: WalletBalance[],
  factor: number,
): { amount: number; brl: number } {
  let amount = 0;
  let brl = 0;

  for (const wallet of wallets) {
    amount += wallet.balance;
    brl += wallet.average ? brlOf(wallet.balance, scaledRate(wallet.average), factor) : 0;
  }

  return { amount, brl };
}
// FR 22: from the end date, the balances and their value at each wallet's average cost.
export function leftover(
  wallets: WalletBalance[],
  today: string,
  endDate: string,
  factor: number,
): { amount: number; brl: number } | null {
  return today < endDate ? null : heldValue(wallets, factor);
}
// FR 23: Σ (BRL received − fee − foreign × the wallet average); wallets without average are left out.
export function exchangeResult(
  exchanges: ExchangeBack[],
  averages: Record<string, null | string | undefined>,
  factor: number,
): { brl: number; exchanges: number } {
  let brl = 0;
  let counted = 0;

  for (const exchange of exchanges) {
    const average = averages[exchange.walletAccountId];

    if (!average) {
      continue;
    }

    brl +=
      exchange.brlReceived - exchange.fee - brlOf(exchange.foreign, scaledRate(average), factor);
    counted += 1;
  }

  return { brl, exchanges: counted };
}

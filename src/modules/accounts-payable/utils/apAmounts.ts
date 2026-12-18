import type { AccountPayable } from '../../../shared/types';

type APAmounts = Pick<AccountPayable, 'totalAmount' | 'paidAmount' | 'pendingAmount' | 'status' | 'currency' | 'totalAmountPen'> & { payments?: unknown[] };

const round2 = (value: number) => Math.round(value * 100) / 100;

export const currencySymbol = (currency?: string) => (currency === 'USD' ? '$' : 'S/');

export const formatAmount = (amount: number, currency?: string) => `${currencySymbol(currency)} ${amount.toFixed(2)}`;

/** PEN per USD stored when the purchase was registered (USD debts with a PEN equivalent only). */
export function apStoredRate(ap: APAmounts): number | undefined {
  return ap.currency === 'USD' && ap.totalAmount > 0 && (ap.totalAmountPen ?? 0) > 0 ? ap.totalAmountPen! / ap.totalAmount : undefined;
}

/**
 * Pending amount in the debt's own currency (mirrors the backend helper).
 * Payments are always recorded in soles; older USD records stored the PEN remainder in pendingAmount,
 * so a USD debt with payments derives its USD balance from the unpaid share of its PEN equivalent.
 */
export function apPendingInCurrency(ap: APAmounts): number {
  if (ap.status === 'PAID') return 0;
  const rate = apStoredRate(ap);
  if (rate && (ap.payments?.length ?? 0) > 0) return round2(Math.max(0, ap.totalAmountPen! - ap.paidAmount) / rate);
  return ap.pendingAmount;
}

/** Maximum the backend accepts as a payment, in soles (payments are always registered in PEN). */
export function apPendingInPen(ap: APAmounts): number {
  if (ap.status === 'PAID') return 0;
  const totalInPen = ap.currency === 'USD' && ap.totalAmountPen ? ap.totalAmountPen : ap.totalAmount;
  return round2(Math.max(0, totalInPen - ap.paidAmount));
}

/** Soles equivalent of an amount expressed in the debt's currency: stored purchase rate first, then the reference rate. */
export function apAmountInPen(ap: APAmounts, amount: number, referenceRate?: number): number | undefined {
  if (ap.currency !== 'USD') return amount;
  const rate = apStoredRate(ap) ?? referenceRate;
  return rate ? round2(amount * rate) : undefined;
}

export type CurrencyTotals = { PEN: number; USD: number };

/** Adds amounts per currency: soles and dollars are never added together. */
export function sumByCurrency(items: { amount: number; currency?: string }[]): CurrencyTotals {
  const totals = items.reduce<CurrencyTotals>((acc, item) => {
    acc[item.currency === 'USD' ? 'USD' : 'PEN'] += item.amount;
    return acc;
  }, { PEN: 0, USD: 0 });
  return { PEN: round2(totals.PEN), USD: round2(totals.USD) };
}

export function formatCurrencyTotals(totals: CurrencyTotals): string {
  const parts = [];
  if (totals.PEN > 0 || totals.USD === 0) parts.push(formatAmount(totals.PEN, 'PEN'));
  if (totals.USD > 0) parts.push(formatAmount(totals.USD, 'USD'));
  return parts.join(' + ');
}

/** Due dates are calendar days: read the YYYY-MM-DD part so the UTC midnight value is not shifted to the previous day in Lima. */
export function formatDueDate(value?: string, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return '-';
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('es-PE', options);
}

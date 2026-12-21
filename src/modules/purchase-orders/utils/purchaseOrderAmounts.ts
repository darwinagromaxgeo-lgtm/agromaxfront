import type { PurchaseOrderTaxType } from '../../../shared/types';

export const IGV_RATE = 0.18;
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export interface OrderLineAmounts { subtotal: number; igv: number; total: number }

/**
 * Same math as the server (purchaseOrderLine): `unitPrice` carries IGV when `includesIgv`,
 * otherwise it is the base price and IGV is added on top. Only GRAVADO lines pay IGV.
 */
export function purchaseOrderLine(quantity: number, unitPrice: number, taxType: PurchaseOrderTaxType, includesIgv: boolean): OrderLineAmounts {
  const q = Number.isFinite(quantity) ? quantity : 0;
  const p = Number.isFinite(unitPrice) ? unitPrice : 0;
  const taxed = taxType === 'GRAVADO';
  if (includesIgv) {
    const total = round2(q * p);
    const subtotal = taxed ? round2(total / (1 + IGV_RATE)) : total;
    return { subtotal, igv: round2(total - subtotal), total };
  }
  const subtotal = round2(q * p);
  const igv = taxed ? round2(subtotal * IGV_RATE) : 0;
  return { subtotal, igv, total: round2(subtotal + igv) };
}

export function purchaseOrderTotals(lines: OrderLineAmounts[]): OrderLineAmounts {
  const sum = (key: keyof OrderLineAmounts) => round2(lines.reduce((total, line) => total + line[key], 0));
  return { subtotal: sum('subtotal'), igv: sum('igv'), total: sum('total') };
}

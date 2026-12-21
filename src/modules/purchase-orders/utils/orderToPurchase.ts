import type { PurchaseOrder, PurchaseOrderTaxType } from '../../../shared/types';
import { PURCHASE_ORDER_STATUS } from './purchaseOrderLabels';

/**
 * What the new-purchase form takes from an approved order. The purchase form is typed with the
 * unit price WITHOUT IGV (it derives the price with IGV and the acquisition cost itself), so every
 * line carries the order's `unitPriceSinIgv`; for EXONERADO/INAFECTO lines both prices are equal.
 */
export interface PurchasePrefill {
  companyId: string;
  supplier: string;
  supplierId: string;
  supplierRuc: string;
  currency: 'PEN' | 'USD';
  exchangeRate: number | null;
  /** Invoice total in the order's currency (the user adjusts it to the supplier's invoice). */
  total: number;
  paymentType: 'CONTADO' | 'CREDITO';
  creditDays?: number;
  items: { productId: string; quantity: number; taxType: PurchaseOrderTaxType; unitPriceSinIgv: number }[];
}

/** Null when the order can be converted, otherwise the reason in Spanish. */
export function orderConversionError(order: Pick<PurchaseOrder, 'status' | 'orderNumber'>): string | null {
  if (order.status === 'APPROVED') return null;
  const state = PURCHASE_ORDER_STATUS[order.status]?.label.toLowerCase() || order.status;
  return `La orden ${order.orderNumber} está ${state}: solo una orden aprobada se puede convertir en compra.`;
}

export function purchasePrefillFromOrder(order: PurchaseOrder): PurchasePrefill {
  const credit = order.paymentForm !== 'CONTADO';
  return {
    companyId: order.companyId,
    supplier: order.supplier,
    supplierId: order.supplierId || '',
    supplierRuc: order.supplierRuc || '',
    currency: order.currency === 'USD' ? 'USD' : 'PEN',
    exchangeRate: order.currency === 'USD' && order.exchangeRate ? order.exchangeRate : null,
    total: order.total,
    paymentType: credit ? 'CREDITO' : 'CONTADO',
    ...(credit && order.creditDays ? { creditDays: order.creditDays } : {}),
    items: order.items.map(item => ({
      productId: item.productId,
      quantity: item.quantity,
      taxType: item.taxType || 'GRAVADO',
      unitPriceSinIgv: item.taxType === 'GRAVADO' ? item.unitPriceSinIgv : item.unitPriceConIgv,
    })),
  };
}

import type { PriceTier } from '../../../shared/types';
import { purchaseMarkups } from '../../price-tiers/utils/purchaseMarkup';

export type PurchasePriceRounding = 'EXACT' | 'DOWN' | 'UP';

export const purchasePriceRoundingLabels: Record<PurchasePriceRounding, string> = {
  EXACT: 'Exacto',
  DOWN: 'Al sol inferior',
  UP: 'Al sol superior',
};

export interface PurchaseFormItem {
  productId: string;
  quantity: number;
  lotNumber?: string;
  expirationDate?: string;
  taxType?: string;
  unitPriceSinIgv: number;
  unitPriceConIgv: number;
  flete: number;
  otrosCostos: number;
  costoAdquisicion: number;
  markupPercent: number;
  precioVenta: number;
  markupMinoristaPercent: number;
  precioMinorista: number;
  markupEspecialPercent: number;
  precioEspecial: number;
  minMarginPercent: number;
  precioVentaMode: 'markup' | 'direct';
  precioMinoristaMode: 'markup' | 'direct';
  precioEspecialMode: 'markup' | 'direct';
}

export function emptyPurchaseItem(tiers: readonly PriceTier[] = []): PurchaseFormItem {
  return {
    productId: '', quantity: 0, lotNumber: '', expirationDate: '',
    taxType: 'GRAVADO', unitPriceSinIgv: 0, unitPriceConIgv: 0, flete: 0, otrosCostos: 0,
    costoAdquisicion: 0, ...purchaseMarkups(tiers), precioVenta: 0, precioMinorista: 0, precioEspecial: 0,
    minMarginPercent: 5,
    precioVentaMode: 'markup', precioMinoristaMode: 'markup', precioEspecialMode: 'markup',
  };
}

const cents = (amount: number) => Math.round(amount * 100) / 100;

export function purchasePriceFromMarkup(
  cost: number,
  markup: number,
  minMargin: number,
  rounding: PurchasePriceRounding,
) {
  if (cost <= 0) return 0;
  const exact = cents(cost * (1 + markup / 100));
  if (rounding === 'UP') return Math.ceil(exact);
  if (rounding === 'DOWN') {
    const whole = Math.floor(exact);
    const floor = cents(cost * (1 + minMargin / 100));
    return whole > 0 && whole >= floor ? whole : exact;
  }
  return exact;
}

export function purchaseMarkupFromPrice(cost: number, price: number) {
  return cost > 0 ? Math.round((price / cost - 1) * 10000) / 100 : 0;
}

export function recalculatePurchaseItem(
  item: PurchaseFormItem,
  exchangeRate: number,
  isUsd: boolean,
  rounding: PurchasePriceRounding,
): PurchaseFormItem {
  const isExempt = item.taxType === 'INAFECTO' || item.taxType === 'EXONERADO';
  const unitPriceConIgv = isExempt ? item.unitPriceSinIgv : cents(item.unitPriceSinIgv * 1.18);
  const unitCostPen = isUsd ? cents(unitPriceConIgv * exchangeRate) : unitPriceConIgv;
  const cost = cents(unitCostPen + item.flete + item.otrosCostos);
  const calculate = (price: number, markup: number, mode: 'markup' | 'direct') =>
    mode === 'markup'
      ? { price: purchasePriceFromMarkup(cost, markup, item.minMarginPercent, rounding), markup }
      : { price, markup: purchaseMarkupFromPrice(cost, price) };
  const retail = calculate(item.precioVenta, item.markupPercent, item.precioVentaMode);
  const wholesale = calculate(item.precioMinorista, item.markupMinoristaPercent, item.precioMinoristaMode);
  const special = calculate(item.precioEspecial, item.markupEspecialPercent, item.precioEspecialMode);

  return {
    ...item, unitPriceConIgv, costoAdquisicion: cost,
    precioVenta: retail.price, markupPercent: retail.markup,
    precioMinorista: wholesale.price, markupMinoristaPercent: wholesale.markup,
    precioEspecial: special.price, markupEspecialPercent: special.markup,
  };
}

import type { PurchaseOrder, PurchaseOrderPaymentForm, PurchaseOrderTaxType, SavePurchaseOrder } from '../../../shared/types';
import { purchaseOrderLine, purchaseOrderTotals } from './purchaseOrderAmounts';
import { toDateInput } from './purchaseOrderLabels';

export interface OrderFormItem {
  key: string;
  productId: string;
  /** Kept as typed so partial input ("1.") and the 3/4-decimal limits can be validated. */
  quantity: string;
  unitPrice: string;
  taxType: PurchaseOrderTaxType;
}

export interface OrderFormState {
  companyId: string;
  supplierId: string;
  supplier: string;
  supplierRuc: string;
  supplierContact: string;
  supplierPhone: string;
  supplierEmail: string;
  issueDate: string;
  quotationValidUntil: string;
  expectedDeliveryDate: string;
  currency: 'PEN' | 'USD';
  exchangeRate: string;
  priceIncludesIgv: boolean;
  deliveryPlace: string;
  deliveryAddress: string;
  transport: string;
  transportRuc: string;
  transportAddress: string;
  paymentForm: PurchaseOrderPaymentForm;
  creditDays: string;
  requestedBy: string;
  notes: string;
  items: OrderFormItem[];
}

/** Same limits as the API (SavePurchaseOrderDto). */
export const ORDER_TEXT_LIMITS = {
  supplier: 200, supplierContact: 120, supplierPhone: 40, deliveryPlace: 120, deliveryAddress: 250,
  transport: 120, transportAddress: 250, requestedBy: 120, notes: 1000,
} as const;

let itemSeq = 0;
export const newOrderItem = (patch: Partial<OrderFormItem> = {}): OrderFormItem => ({
  key: `item-${++itemSeq}`, productId: '', quantity: '', unitPrice: '', taxType: 'GRAVADO', ...patch,
});

export function emptyOrderForm(defaults: { issueDate: string; companyId?: string; requestedBy?: string }): OrderFormState {
  return {
    companyId: defaults.companyId || '', supplierId: '', supplier: '', supplierRuc: '', supplierContact: '', supplierPhone: '', supplierEmail: '',
    issueDate: defaults.issueDate, quotationValidUntil: '', expectedDeliveryDate: '', currency: 'PEN', exchangeRate: '', priceIncludesIgv: true,
    deliveryPlace: '', deliveryAddress: '', transport: '', transportRuc: '', transportAddress: '',
    paymentForm: 'CONTADO', creditDays: '', requestedBy: defaults.requestedBy || '', notes: '', items: [newOrderItem()],
  };
}

/** Form values for editing an existing order. Unit prices come back as they were typed (with or without IGV). */
export function orderToForm(order: PurchaseOrder): OrderFormState {
  return {
    companyId: order.companyId, supplierId: order.supplierId || '', supplier: order.supplier, supplierRuc: order.supplierRuc || '',
    supplierContact: order.supplierContact || '', supplierPhone: order.supplierPhone || '', supplierEmail: order.supplierEmail || '',
    issueDate: toDateInput(order.issueDate), quotationValidUntil: toDateInput(order.quotationValidUntil), expectedDeliveryDate: toDateInput(order.expectedDeliveryDate),
    currency: order.currency || 'PEN', exchangeRate: order.exchangeRate ? String(order.exchangeRate) : '', priceIncludesIgv: order.priceIncludesIgv,
    deliveryPlace: order.deliveryPlace || '', deliveryAddress: order.deliveryAddress || '', transport: order.transport || '',
    transportRuc: order.transportRuc || '', transportAddress: order.transportAddress || '',
    paymentForm: order.paymentForm || 'CONTADO', creditDays: order.creditDays ? String(order.creditDays) : '',
    requestedBy: order.requestedBy || '', notes: order.notes || '',
    items: order.items.map(item => newOrderItem({
      productId: item.productId, quantity: String(item.quantity), taxType: item.taxType,
      unitPrice: String(order.priceIncludesIgv ? item.unitPriceConIgv : item.unitPriceSinIgv),
    })),
  };
}

const normalize = (value: string) => value.trim().replace(',', '.');
export const parseAmount = (value: string) => { const text = normalize(value); return text === '' ? NaN : Number(text); };
const hasMaxDecimals = (value: string, decimals: number) => new RegExp(`^\\d+(\\.\\d{0,${decimals}})?$`).test(normalize(value));
const RUC = /^\d{11}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Live amounts for the form preview (the server recalculates on save). */
export function formAmounts(form: Pick<OrderFormState, 'items' | 'priceIncludesIgv'>) {
  const lines = form.items.map(item => purchaseOrderLine(parseAmount(item.quantity) || 0, parseAmount(item.unitPrice) || 0, item.taxType, form.priceIncludesIgv));
  return { lines, ...purchaseOrderTotals(lines) };
}

/** First problem found, in form order, or null. Mirrors the API validation. */
export function validateOrderForm(form: OrderFormState): string | null {
  if (!form.companyId) return 'Elige la empresa que compra';
  if (!form.supplier.trim()) return 'Indica el proveedor';
  if (form.supplier.trim().length > ORDER_TEXT_LIMITS.supplier) return 'El nombre del proveedor es demasiado largo';
  if (form.supplierRuc && !RUC.test(form.supplierRuc)) return 'El RUC del proveedor debe tener 11 dígitos';
  if (form.supplierEmail.trim() && !EMAIL.test(form.supplierEmail.trim())) return 'Correo del proveedor no válido';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.issueDate)) return 'Indica la fecha de emisión';
  if (form.quotationValidUntil && form.quotationValidUntil < form.issueDate) return 'La validez de la cotización no puede ser anterior a la emisión';
  if (form.expectedDeliveryDate && form.expectedDeliveryDate < form.issueDate) return 'La entrega esperada no puede ser anterior a la emisión';
  if (form.currency === 'USD') {
    const rate = parseAmount(form.exchangeRate);
    if (!(rate > 0)) return 'Indica el tipo de cambio para una orden en dólares';
    if (!hasMaxDecimals(form.exchangeRate, 4)) return 'El tipo de cambio admite hasta 4 decimales';
  }
  if (form.transportRuc && !RUC.test(form.transportRuc)) return 'El RUC del transportista debe tener 11 dígitos';
  if (form.paymentForm !== 'CONTADO') {
    const days = parseAmount(form.creditDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) return 'Indica los días de crédito (de 1 a 365)';
  }
  for (const [field, limit] of Object.entries(ORDER_TEXT_LIMITS)) {
    if (field !== 'supplier' && String(form[field as keyof OrderFormState] ?? '').trim().length > limit) return `Uno de los textos supera los ${limit} caracteres`;
  }
  if (!form.items.length) return 'Agrega al menos un producto';
  const seen = new Set<string>();
  for (const [index, item] of form.items.entries()) {
    const line = `línea ${index + 1}`;
    if (!item.productId) return `Elige el producto de la ${line}`;
    if (seen.has(item.productId)) return 'Un producto aparece dos veces: suma las cantidades en una sola línea';
    seen.add(item.productId);
    const quantity = parseAmount(item.quantity);
    if (!(quantity > 0)) return `La cantidad de la ${line} debe ser mayor a cero`;
    if (!hasMaxDecimals(item.quantity, 3)) return `La cantidad de la ${line} admite hasta 3 decimales`;
    const price = parseAmount(item.unitPrice);
    if (!(price >= 0)) return `Indica el precio unitario de la ${line}`;
    if (!hasMaxDecimals(item.unitPrice, 4)) return `El precio de la ${line} admite hasta 4 decimales`;
  }
  return null;
}

export function orderFormToPayload(form: OrderFormState): SavePurchaseOrder {
  const usd = form.currency === 'USD';
  const credit = form.paymentForm !== 'CONTADO';
  return {
    companyId: form.companyId,
    supplierId: form.supplierId || undefined,
    supplier: form.supplier.trim(),
    supplierRuc: form.supplierRuc.trim(),
    supplierContact: form.supplierContact.trim(),
    supplierPhone: form.supplierPhone.trim(),
    supplierEmail: form.supplierEmail.trim(),
    issueDate: form.issueDate,
    quotationValidUntil: form.quotationValidUntil,
    expectedDeliveryDate: form.expectedDeliveryDate,
    currency: form.currency,
    ...(usd ? { exchangeRate: parseAmount(form.exchangeRate) } : {}),
    priceIncludesIgv: form.priceIncludesIgv,
    deliveryPlace: form.deliveryPlace.trim(),
    deliveryAddress: form.deliveryAddress.trim(),
    transport: form.transport.trim(),
    transportRuc: form.transportRuc.trim(),
    transportAddress: form.transportAddress.trim(),
    paymentForm: form.paymentForm,
    ...(credit ? { creditDays: parseAmount(form.creditDays) } : {}),
    requestedBy: form.requestedBy.trim(),
    notes: form.notes.trim(),
    items: form.items.map(item => ({
      productId: item.productId, quantity: parseAmount(item.quantity), unitPrice: parseAmount(item.unitPrice), taxType: item.taxType,
    })),
  };
}

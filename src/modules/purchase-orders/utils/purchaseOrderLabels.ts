import type { PurchaseOrder, PurchaseOrderPaymentForm, PurchaseOrderStatus, PurchaseOrderTaxType } from '../../../shared/types';

export const PURCHASE_ORDER_STATUS: Record<PurchaseOrderStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Aprobada', className: 'bg-blue-100 text-blue-800' },
  CONVERTED: { label: 'Convertida', className: 'bg-primary-100 text-primary-800' },
  CANCELLED: { label: 'Anulada', className: 'bg-red-100 text-red-800' },
};

export const PAYMENT_FORM_LABEL: Record<PurchaseOrderPaymentForm, string> = {
  CONTADO: 'Contado',
  CREDITO: 'Crédito',
  LETRA: 'Letra',
};

export const TAX_TYPE_LABEL: Record<PurchaseOrderTaxType, string> = {
  GRAVADO: 'Gravado (IGV 18%)',
  EXONERADO: 'Exonerado',
  INAFECTO: 'Inafecto',
};

/** Usual supplier credit terms, offered as quick chips. */
export const PURCHASE_ORDER_CREDIT_DAYS = [15, 20, 30, 45, 60, 150] as const;

/** Fixed delivery conditions printed on every order. */
export const PURCHASE_ORDER_CONDITIONS = [
  'Toda guía de remisión o factura deberá incluir el número de esta orden de compra.',
  'Los productos solicitados deberán contar con más de un año de vida útil. La mercadería con una fecha de vencimiento menor a la indicada será devuelta.',
  'No se aceptará mercadería cuyos productos o precios no figuren en esta orden de compra.',
];

export const canEditOrder = (order: Pick<PurchaseOrder, 'status'>) => order.status === 'PENDING' || order.status === 'APPROVED';

export const currencySymbol = (currency?: 'PEN' | 'USD') => (currency === 'USD' ? 'US$' : 'S/');

export function formatMoney(value: number, currency?: 'PEN' | 'USD') {
  return `${currencySymbol(currency)} ${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Calendar dates (issue, delivery…) are stored at UTC midnight: read them in UTC so they don't move a day back. */
export function formatOrderDate(value?: string, month: 'long' | '2-digit' = '2-digit') {
  if (!value) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) value = `${value}T00:00:00Z`;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? parsed.toLocaleDateString('es-PE', { timeZone: 'UTC', day: '2-digit', month, year: 'numeric' })
    : '—';
}

/** Moments (creation, approval…) are shown in Peru time. */
export function formatOrderMoment(value?: string) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? parsed.toLocaleString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
}

/** YYYY-MM-DD for a date input. */
export const toDateInput = (value?: string) => (value ? value.slice(0, 10) : '');

/** Adds calendar days to a YYYY-MM-DD date. */
export function addDaysToDate(date: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(days)) return '';
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function paymentTermsLabel(order: Pick<PurchaseOrder, 'paymentForm' | 'creditDays'>) {
  const form = PAYMENT_FORM_LABEL[order.paymentForm] || order.paymentForm;
  return order.paymentForm !== 'CONTADO' && order.creditDays ? `${form} a ${order.creditDays} días` : form;
}

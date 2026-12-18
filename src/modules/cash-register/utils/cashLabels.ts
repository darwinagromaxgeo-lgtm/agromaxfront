export const cashCategoryLabels: Record<string, string> = {
  SALE: 'Cobro de venta', CREDIT_PAYMENT: 'Abono de crédito', PURCHASE: 'Compra',
  ADJUSTMENT: 'Ajuste', OTHER: 'Otro', OPERATING_EXPENSE: 'Gasto operativo',
  WITHDRAWAL: 'Retiro', CAPITAL_CONTRIBUTION: 'Aporte a caja',
};

/** Receipt shown for a cash entry: "Boleta B001-00000012", "Nota de venta NV01-00000003" or "". */
export function entryVoucherLabel(entry: { voucherType?: string; voucherSeries?: string; voucherNumber?: string }): string {
  const number = [entry.voucherSeries, entry.voucherNumber].filter(Boolean).join('-');
  const type = entry.voucherType === 'FACTURA' ? 'Factura' : entry.voucherType === 'BOLETA' ? 'Boleta' : number ? 'Nota de venta' : '';
  return [type, number].filter(Boolean).join(' ');
}

export interface StockValuationRow {
  productId: string;
  name: string;
  categoryId?: string;
  unit?: string;
  isActive?: boolean;
  quantity: number;
  purchase?: {
    id: string;
    unitCost: number;
    date: string;
    documentType?: string;
    documentSeries?: string;
    documentNumber?: string;
  };
}

export function stockValuationSubtotal(row: StockValuationRow) {
  if (!row.purchase) return undefined;
  const cents = row.quantity * row.purchase.unitCost * 100;
  return Math.round(cents + Number.EPSILON * Math.abs(cents)) / 100;
}

export function stockValuationTotal(rows: StockValuationRow[]) {
  return rows.reduce((cents, row) => cents + Math.round((stockValuationSubtotal(row) ?? 0) * 100), 0) / 100;
}

export function stockCostDocument(purchase: StockValuationRow['purchase']) {
  if (!purchase) return '';
  const identifier = [purchase.documentSeries, purchase.documentNumber].filter(Boolean).join('-');
  return [purchase.documentType, identifier].filter(Boolean).join(' ');
}

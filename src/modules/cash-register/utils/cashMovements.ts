import type { CashRegisterEntry } from '../../../shared/types';
import * as XLSX from 'xlsx';
import { cashMethodKey, entryPaymentMethod } from './cashSummary';
import { cashCategoryLabels } from './cashLabels';

export function filterCashEntries(entries: CashRegisterEntry[], filters: { search: string; type: string; category: string; method: string; showDeleted: boolean }) {
  const search = filters.search.trim().toLocaleLowerCase('es');
  return entries.filter(e => (filters.showDeleted || !e.isDeleted)
    && (!filters.type || e.type === filters.type)
    && (!filters.category || e.category === filters.category)
    && (!filters.method || (cashMethodKey(entryPaymentMethod(e)) || '__unknown') === filters.method)
    && (!search || [e.description, e.referenceId, [e.voucherSeries, e.voucherNumber].filter(Boolean).join('-'), entryPaymentMethod(e), e.deleteReason, e.fundingNote].filter(Boolean).join(' ').toLocaleLowerCase('es').includes(search)));
}

export function movementsWorkbook(entries: CashRegisterEntry[]) {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Fecha y hora (Lima)', 'Tipo', 'Categoría', 'Descripción', 'Método', 'Monto S/', 'Estado', 'Referencia', 'Comprobante', 'Origen del egreso', 'De esta caja S/', 'De otra caja S/'],
    ...entries.map(entry => {
      const isExpense = entry.type === 'EXPENSE';
      const fromRegister = isExpense ? entry.amountFromRegister : undefined;
      const externalAmount = fromRegister == null ? undefined : Math.round((entry.amount - fromRegister) * 100) / 100;
      const origin = isExpense ? fromRegister == null ? 'Sin registrar' : entry.fundingNote || 'Caja del día' : '';
      return [
        entry.createdAt ? new Date(entry.createdAt).toLocaleString('es-PE', { timeZone: 'America/Lima' }) : '',
        isExpense ? 'Egreso' : 'Ingreso', cashCategoryLabels[entry.category] ?? entry.category, entry.description, entryPaymentMethod(entry) || 'Sin identificar',
        entry.amount, entry.isDeleted ? 'Anulado' : 'Activo', entry.referenceId || '',
        [entry.voucherSeries, entry.voucherNumber].filter(Boolean).join('-'), origin, fromRegister, externalAmount,
      ];
    }),
  ]);
  sheet['!cols'] = [22, 12, 23, 60, 22, 16, 12, 28, 24, 34, 18, 18].map(wch => ({ wch }));
  sheet['!autofilter'] = { ref: sheet['!ref']! };
  entries.forEach((_, index) => {
    for (const column of ['F', 'K', 'L']) {
      const cell = sheet[`${column}${index + 2}`];
      if (cell) cell.z = '#,##0.00';
    }
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Movimientos');
  return workbook;
}

export function downloadMovements(entries: CashRegisterEntry[], date: string) {
  XLSX.writeFile(movementsWorkbook(entries), `Caja-${date}.xlsx`, { bookType: 'xlsx', compression: true });
}

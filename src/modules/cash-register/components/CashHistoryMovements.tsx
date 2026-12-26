import { SelectField } from '../../../shared/components/SelectField';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Pagination } from '../../../shared/components/Pagination';
import type { CashRegister, CashRegisterEntry } from '../../../shared/types';
import { filterCashEntries } from '../utils/cashMovements';
import { cashBalancesForExpenses } from '../utils/expenseFunding';
import { groupEntries, groupPaymentAmounts } from '../utils/groupEntries';
import { entryPaymentMethod } from '../utils/cashSummary';
import { cashCategoryLabels, money } from './CashOverview';
import { entryVoucherLabel } from '../utils/cashLabels';
import { ExpenseFundingDetail } from './ExpenseFundingFields';

const PAGE_SIZE = 12;
/** Sale entries registered since the client is copied to the cash movement. */
type HistoryEntry = CashRegisterEntry & { clientName?: string };

export function cashHistoryTime(date: string) {
  return new Date(date).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' });
}

export function CashHistoryMovements({ register, salesOnly }: { register: CashRegister; salesOnly: boolean }) {
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const entries = salesOnly ? register.entries.filter(entry => entry.type === 'INCOME' && entry.category === 'SALE') : register.entries;
  const groups = groupEntries(entries, true);
  const methods = groupPaymentAmounts(entries);
  const filteredIds = new Set(filterCashEntries(entries, { search, type: '', category: '', method, showDeleted }).map(entry => entry.id));
  const visible = groups.filter(group => group.entries.some(entry => filteredIds.has(entry.id)));
  const pageCount = Math.ceil(visible.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const cashBalances = salesOnly ? undefined : cashBalancesForExpenses(register.openingBalance, register.entries);
  const activeSales = salesOnly ? entries.filter(entry => !entry.isDeleted) : [];
  const salesTotal = activeSales.reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0) / 100;

  return <section aria-label={salesOnly ? 'Ventas cobradas' : 'Todos los movimientos'} className="space-y-3">
    {salesOnly && activeSales.length > 0 && <div aria-label="Cobrado por método de pago" className="flex flex-wrap items-center gap-2 rounded-xl border border-primary-100 bg-primary-50/60 p-3 text-sm">
      <span className="font-semibold text-gray-700">Cobrado {money(salesTotal)}</span>
      {groupPaymentAmounts(activeSales).map(payment => <span key={payment.key} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 shadow-sm">{payment.name} <span className="tabular-nums">{money(payment.amount)}</span></span>)}
    </div>}
    <div className="grid items-end gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)_auto]">
      <label className="block text-xs font-semibold text-gray-700">
        Buscar
        <span className="relative mt-1 block">
          <Search aria-hidden="true" size={15} className="absolute left-3 top-2.5 text-gray-400" />
          <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Producto, referencia o comprobante" className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm font-normal" />
        </span>
      </label>
      <label className="block text-xs font-semibold text-gray-700">
        Método de pago
        <SelectField value={method} onChange={event => { setMethod(event.target.value); setPage(1); }} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white p-2 text-sm font-normal">
          <option value="">Todos</option>
          {methods.map(payment => <option key={payment.key} value={payment.key}>{payment.name}</option>)}
        </SelectField>
      </label>
      <label className="flex min-h-9 items-center gap-2 text-xs font-medium text-gray-700">
        <input type="checkbox" checked={showDeleted} onChange={event => { setShowDeleted(event.target.checked); setPage(1); }} className="accent-primary-600" />
        Incluir anulados
      </label>
    </div>
    {visible.length === 0
      ? <p className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-600">{salesOnly ? 'No hay ventas cobradas para esta búsqueda.' : 'No hay movimientos para esta búsqueda.'}</p>
      : <div className="overflow-hidden rounded-xl border border-gray-200">
        <table className="block w-full text-sm sm:table">
          <caption className="sr-only">{salesOnly ? 'Ventas y métodos de pago' : 'Detalle de movimientos de caja'}</caption>
          <thead className="hidden bg-gray-50 text-left text-xs text-gray-600 sm:table-header-group">
            <tr>
              <th scope="col" className="px-3 py-3">Hora</th>
              <th scope="col" className="px-3 py-3">{salesOnly ? 'Venta y comprobante' : 'Movimiento y comprobante'}</th>
              <th scope="col" className="px-3 py-3">Método de pago</th>
              <th scope="col" className="px-3 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-gray-100 sm:table-row-group">
            {pageRows.map(group => {
              const first: HistoryEntry = group.entries[0];
              const cash = cashBalances?.get(first.id);
              const sale = first.category === 'SALE' && first.type === 'INCOME';
              const voucher = group.entries.find(entry => entry.voucherSeries || entry.voucherNumber) ?? first;
              const voucherLabel = entryVoucherLabel(voucher);
              const clientName = group.entries.map(entry => (entry as HistoryEntry).clientName).find(Boolean);
              return <tr key={group.groupId ?? first.id} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 p-3 sm:table-row sm:p-0 ${first.isDeleted ? 'bg-gray-50 text-gray-500' : 'text-gray-900'}`}>
                <td className="col-start-1 row-start-1 whitespace-nowrap text-xs text-gray-600 sm:px-3 sm:py-3 sm:align-top">
                  {first.createdAt ? cashHistoryTime(first.createdAt) : '—'}
                </td>
                <td className="col-start-1 row-start-2 min-w-0 sm:px-3 sm:py-3 sm:align-top">
                  {!salesOnly && <p className="mb-0.5 text-xs text-gray-600">{cashCategoryLabels[first.category]}</p>}
                  <p className="break-words font-semibold leading-5">{first.description.replace(/\s*\[[^\]]+\]\s*$/, '').replace(/\s*\(\d+ de \d+\)\s*$/, '')}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-600">
                    {voucherLabel && <span className="font-medium text-gray-800">{voucherLabel}</span>}
                    {clientName && <span>Cliente: {clientName}</span>}
                    {first.referenceId && <span title={first.referenceId}>Ref. {first.referenceId.slice(-8)}</span>}
                    {first.referenceId && first.referenceType === 'Sale' && <Link to={`/sales?saleId=${first.referenceId}`} className="font-semibold text-primary-700 hover:underline">Ver en Ventas</Link>}
                    {first.isDeleted && <strong>Anulado</strong>}
                  </p>
                  {first.isDeleted && first.deleteReason && <p className="mt-1 text-xs text-gray-600">{first.deleteReason}</p>}
                  <ExpenseFundingDetail entry={first} />
                  {cash && <div className="mt-1 text-xs text-gray-600">
                    Efectivo antes {money(cash.before)} · Después {money(cash.after)}
                    {cash.after < 0 && <p className="mt-0.5 font-semibold text-red-700">El egreso supera el efectivo registrado.</p>}
                  </div>}
                  {!sale && group.entries.length > 1 && <details className="mt-1 text-xs text-gray-600">
                    <summary className="cursor-pointer font-medium">Ver los {group.entries.length} movimientos</summary>
                    <ul className="mt-1 list-inside list-disc">{group.entries.map(entry => <li key={entry.id}>{entry.description} · {entryPaymentMethod(entry) || 'Sin identificar'} · {money(entry.amount)}</li>)}</ul>
                  </details>}
                </td>
                <td className="col-span-2 row-start-3 sm:px-3 sm:py-3 sm:align-top">
                  <ul className="flex flex-wrap gap-1.5 sm:flex-col">
                    {groupPaymentAmounts(group.entries).map(payment => <li key={payment.key} className="flex w-fit flex-wrap items-center gap-x-2 rounded-md bg-gray-100 px-2 py-1 text-xs">
                      <span className="font-semibold">{payment.name}</span>
                      <span className="whitespace-nowrap tabular-nums">{money(payment.amount)}</span>
                    </li>)}
                  </ul>
                </td>
                <td className={`col-start-2 row-start-2 whitespace-nowrap text-right font-bold tabular-nums sm:px-3 sm:py-3 sm:align-top ${first.isDeleted ? 'line-through' : first.type === 'INCOME' ? 'text-primary-700' : 'text-red-700'}`}>
                  {first.type === 'EXPENSE' ? '−' : '+'} {money(group.total ?? first.amount)}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
    {visible.length > 0 && <p className="text-xs text-gray-600">Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, visible.length)} de {visible.length} {salesOnly ? 'ventas cobradas' : 'movimientos'}</p>}
    <Pagination page={currentPage} totalPages={pageCount} onPageChange={setPage} />
  </section>;
}

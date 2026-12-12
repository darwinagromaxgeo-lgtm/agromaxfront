import { WriteAccess } from '../../../shared/components/WriteAccess';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCashRegisters, useCashRegisterById, useCloseCashRegister } from '../hooks/useCashRegister';
import { Pagination } from '../../../shared/components/Pagination';
import { Modal } from '../../../shared/components/Modal';
import {
  History, Wallet, Lock, ChevronDown, ChevronRight, Layers,
  TrendingUp, TrendingDown, ArrowRightLeft, Eye, CalendarDays, Receipt,
} from 'lucide-react';
import type { CashRegister, CashRegisterEntry } from '../../../shared/types';
import { getTodayDateString, getMonthRange } from '../../../shared/utils/date.util';
import { groupEntries } from '../utils/groupEntries';
import { CashCloseForm } from '../components/CashCloseForm';
import { CashHistoryBreakdown, CashCountResult, CashMetric, cashCategoryLabels, money } from '../components/CashOverview';
import { ExpenseFundingDetail } from '../components/ExpenseFundingFields';
import { entryPaymentMethod, summarizeCash } from '../utils/cashSummary';
import { cashBalancesForExpenses } from '../utils/expenseFunding';
import { CashPageHeader } from '../components/CashPageHeader';
import { useAuth } from '../../../app/providers/AuthProvider';

const categoryLabels = cashCategoryLabels;

function formatDate(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function CashRegisterHistoryPage() {
  const { selectedBranch } = useAuth();
  const monthRange = getMonthRange();
  const [page, setPage] = useState(1);
  const [startDate, setStartDate] = useState(monthRange.start);
  const [endDate, setEndDate] = useState(monthRange.end);
  const [selectedId, setSelectedId] = useState('');
  const [showDetail, setShowDetail] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeTarget, setCloseTarget] = useState<CashRegister | null>(null);
  const [expandedDetailGroups, setExpandedDetailGroups] = useState<Set<string>>(new Set());

  const { data, isLoading, isError, refetch } = useCashRegisters({ page, limit: 20, startDate: startDate || undefined, endDate: endDate || undefined });
  const { data: loadedDetail } = useCashRegisterById(selectedId);
  const closeRegister = useCloseCashRegister();

  const registers: CashRegister[] = data?.data || [];
  const detail: CashRegister | undefined = loadedDetail ?? registers.find(register => register.id === selectedId);
  const total = data?.total || 0;
  const today = getTodayDateString();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const lastWeekStart = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const setRange = (start: string, end: string) => { setStartDate(start); setEndDate(end); setPage(1); };

  const openDetail = (reg: CashRegister) => { setSelectedId(reg.id); setExpandedDetailGroups(new Set()); setShowDetail(true); };
  const openClose = (reg: CashRegister) => { setCloseTarget(reg); setShowCloseModal(true); };


  const toggleDetailGroup = (id: string) => setExpandedDetailGroups(prev => {
    const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next;
  });

  const rows = registers.map(register => ({ register, summary: summarizeCash(register.openingBalance, register.entries) }));
  const periodSummary = rows.reduce((totals, { register, summary }) => ({
    income: totals.income + summary.income,
    expense: totals.expense + summary.expense,
    externalExpense: totals.externalExpense + summary.externalExpense,
    open: totals.open + Number(register.status === 'OPEN'),
  }), { income: 0, expense: 0, externalExpense: 0, open: 0 });

  // Detail data
  const detailEntries: CashRegisterEntry[] = detail?.entries || [];
  const detailGroups = useMemo(() => groupEntries(detailEntries), [detailEntries]);
  const detailActive = detailEntries.filter(e => !e.isDeleted);
  const detailSummary = summarizeCash(detail?.openingBalance ?? 0, detailEntries);
  const cashBalances = cashBalancesForExpenses(detail?.openingBalance ?? 0, detailEntries);

  const renderDetailEntry = (e: CashRegisterEntry, nested: boolean, key: React.Key) => {
    const cash = cashBalances.get(e.id);
    return (
    <tr key={key} className={`border-b border-gray-50 transition-colors
      ${e.isDeleted ? 'opacity-40 bg-red-50/20' : e.type === 'INCOME' ? 'hover:bg-primary-50/40' : 'hover:bg-red-50/40'}
      ${nested ? 'bg-gray-50/40' : ''}`}>
      <td className={`px-3 py-2.5 ${nested ? 'pl-8' : ''}`}>
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold
          ${e.type === 'INCOME' ? 'bg-primary-100 text-primary-700' : 'bg-red-100 text-red-700'}`}>
          {e.type === 'INCOME' ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
          {e.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
        </span>
        {e.createdAt && (
          <div className="text-[10px] text-gray-400 mt-0.5 font-mono">
            {new Date(e.createdAt).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' })}
          </div>
        )}
      </td>
      <td className="px-3 py-2.5">
        <span className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full font-medium">
          {categoryLabels[e.category] || e.category}
        </span>
      </td>
      <td className="px-3 py-2.5">
        <div className="text-xs text-gray-700 leading-snug">
          {e.description.replace(/\s*\[.*?\]\s*$/, '')}
          <div className="mt-1 font-semibold text-gray-500">{entryPaymentMethod(e) || 'Método sin identificar'}</div>
          <ExpenseFundingDetail entry={e} />
          {cash && <div className="mt-1 text-xs text-gray-600">
            Efectivo registrado antes {money(cash.before)} · Después {money(cash.after)}
            {cash.after < 0 && <p className="mt-0.5 font-semibold text-red-700">El egreso supera el efectivo registrado. Revisa el origen del dinero.</p>}
          </div>}
        </div>
        {e.isDeleted && <div className="text-[10px] text-red-500 mt-0.5 font-medium">✕ Anulado</div>}
      </td>
      <td className="px-3 py-2.5 text-center">
        {e.voucherType === 'BOLETA'
          ? <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-700">Boleta</span>
          : e.voucherType === 'FACTURA'
            ? <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700">Factura</span>
            : <span className="text-gray-300 text-xs">—</span>}
      </td>
      <td className={`px-3 py-2.5 text-right font-bold text-xs ${e.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
        <span className="font-normal opacity-60 mr-0.5">{e.type === 'INCOME' ? '+' : '−'}</span>
        S/ {e.amount.toFixed(2)}
      </td>
    </tr>
    );
  };

  return (
    <div>
      <CashPageHeader history branchName={selectedBranch?.name} />
      <nav aria-label="Secciones de caja" className="my-5 flex gap-2">
        <Link to="/cash-register" className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:border-primary-300 hover:text-primary-700"><Wallet size={15} />Hoy</Link>
        <span aria-current="page" className="flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"><History size={15} />Historial de Cajas</span>
      </nav>
      <section aria-label="Filtrar cajas por fecha" className="mb-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-bold text-gray-900">Elige un período</h2><p className="mt-1 text-xs text-gray-500">Revisa cada cierre y su arqueo de efectivo.</p></div><div className="flex flex-wrap gap-2">{[['Hoy', today, today], ['Ayer', yesterday, yesterday], ['Últimos 7 días', lastWeekStart, today], ['Mes actual', monthRange.start, monthRange.end]].map(([label, start, end]) => <button key={label} onClick={() => setRange(start, end)} className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${startDate === start && endDate === end ? 'border-primary-200 bg-primary-50 text-primary-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>{label}</button>)}</div></div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1 sm:max-w-xs"><label htmlFor="cash-history-from" className="mb-1.5 block text-xs font-semibold text-gray-600">Desde</label><input id="cash-history-from" type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(1); }} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100" /></div>
          <div className="min-w-0 flex-1 sm:max-w-xs"><label htmlFor="cash-history-to" className="mb-1.5 block text-xs font-semibold text-gray-600">Hasta</label><input id="cash-history-to" type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setPage(1); }} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100" /></div>
          {!isError && <p className="pb-2 text-sm text-gray-600"><strong className="text-gray-900">{total}</strong> caja{total === 1 ? '' : 's'} encontrada{total === 1 ? '' : 's'}</p>}
        </div>
      </section>
      {!isLoading && !isError && registers.length > 0 && <div className="mb-2 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CashMetric label="Ingresos de caja" value={periodSummary.income} help="Cobros de todos los métodos" tone="income" icon="income" />
        <CashMetric label="Egresos de caja" value={periodSummary.expense} help="Pagos y retiros que afectan el saldo" tone="expense" icon="expense" />
        <CashMetric label="Pagado con otra caja o fondo" value={periodSummary.externalExpense} help="Egresos cubiertos con fondos externos" icon="expense" />
        <CashMetric label="Movimiento neto" value={periodSummary.income - periodSummary.expense} help="Ingresos menos egresos de caja, sin aperturas" tone="balance" />
      </div>}
      {!isLoading && !isError && registers.length > 0 && <p className="mb-5 text-xs leading-5 text-gray-500">Resumen de las {registers.length} cajas visibles de {total}. {periodSummary.open} abierta{periodSummary.open === 1 ? '' : 's'} en esta página.</p>}

      {/* Registers list */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Table header */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100 bg-gray-50/60">
          <CalendarDays size={14} className="text-gray-400" />
          <span className="text-sm font-semibold text-gray-600">Cajas registradas</span>
        </div>

        {isError ? <div role="alert" className="p-6 text-sm text-red-800">No se pudo cargar el historial. <button onClick={() => void refetch()} className="font-bold underline">Volver a intentar</button></div> : isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary-600" />
          </div>
        ) : registers.length === 0 ? (
          <div className="text-center py-16">
            <CalendarDays size={36} className="mx-auto mb-2 text-gray-200" />
            <p className="text-sm text-gray-400">No hay cajas en este período</p>
          </div>
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[830px]">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="px-5 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Fecha</th>
                <th className="px-5 py-3 text-right text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Apertura</th>
                <th className="px-5 py-3 text-right text-[11px] font-semibold text-primary-500 uppercase tracking-wide">Ingresos</th>
                <th className="px-5 py-3 text-right text-[11px] font-semibold text-red-400 uppercase tracking-wide">Egresos de caja</th>
                <th className="px-5 py-3 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Efectivo esperado</th>
                <th className="px-5 py-3 text-center text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Estado</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ register: reg, summary }) => {
                const isOpen = reg.status === 'OPEN';
                const isToday = reg.date === today;

                return (
                  <tr key={reg.id}
                    className={`border-b border-gray-50 transition-colors hover:bg-gray-50/60
                      ${isToday ? 'bg-primary-50/20' : ''}`}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        {isToday && (
                          <span className="px-1.5 py-0.5 bg-primary-100 text-primary-700 text-[10px] font-bold rounded-full uppercase">Hoy</span>
                        )}
                        <span className="text-sm font-medium text-gray-800 capitalize">{formatDate(reg.date)}</span>
                      </div>
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        {reg.entries.filter(e => !e.isDeleted).length} movimiento{reg.entries.filter(e => !e.isDeleted).length !== 1 ? 's' : ''}
                        {reg.entries.some(e => e.isDeleted) && (
                          <span className="text-red-400 ml-1">· {reg.entries.filter(e => e.isDeleted).length} anulado{reg.entries.filter(e => e.isDeleted).length !== 1 ? 's' : ''}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-sm text-gray-600 font-medium">
                      S/ {reg.openingBalance.toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className="text-sm font-semibold text-primary-700">+ {money(summary.income)}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className="text-sm font-semibold text-red-600">− {money(summary.expense)}</span>
                      {summary.externalExpense > 0 && <div className="text-xs text-indigo-700">De otra caja {money(summary.externalExpense)}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className="text-sm font-bold text-gray-800">{money(reg.cashCount?.expectedAmount ?? summary.expectedCash)}</span>
                      {reg.cashCount && <div className="text-xs text-gray-500">Contado {money(reg.cashCount.countedAmount)}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold
                        ${isOpen ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-500'}`}>
                        {isOpen ? '● Abierta' : '● Cerrada'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5 justify-end">
                        <button onClick={() => openDetail(reg)}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors">
                          <Eye size={12} /> Detalle
                        </button>
                        {isOpen && !isToday && (
                          <WriteAccess><button onClick={() => openClose(reg)}
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">
                            <Lock size={12} /> Cerrar
                          </button></WriteAccess>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </div>

      <div className="mt-4">
        <Pagination page={page} totalPages={Math.ceil(total / 20)} onPageChange={setPage} />
      </div>

      {/* ── Modal detalle ── */}
      <Modal isOpen={showDetail} onClose={() => setShowDetail(false)}
        title={`Caja del ${detail?.date ? formatDate(detail.date) : '...'}`} size="lg">
        <div className="space-y-4">

          {/* Status + notes */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold
              ${detail?.status === 'CLOSED' ? 'bg-gray-100 text-gray-500' : 'bg-primary-100 text-primary-700'}`}>
              {detail?.status === 'CLOSED' ? '● Cerrada' : '● Abierta'}
            </span>
            {detail?.notes && !detail.cashCount && (
              <span className="text-xs text-gray-500 italic">"{detail.notes}"</span>
            )}
          </div>

          {detail && <><CashHistoryBreakdown register={detail} summary={detailSummary} /><CashCountResult register={detail} /></>}
          {/* Entries */}
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-50/60 border-b border-gray-100">
              <Receipt size={13} className="text-gray-400" />
              <span className="text-xs font-semibold text-gray-600">Movimientos</span>
              {detailActive.length > 0 && (
                <span className="px-1.5 py-0.5 bg-gray-200 text-gray-600 text-[10px] font-semibold rounded-full">{detailActive.length}</span>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full">
                <thead className="sticky top-0 bg-white border-b border-gray-100 z-10">
                  <tr>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Tipo</th>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Categoría</th>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Descripción</th>
                    <th className="px-3 py-2 text-center text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Comprobante</th>
                    <th className="px-3 py-2 text-right text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {detailGroups.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-8 text-center text-xs text-gray-400">Sin movimientos</td></tr>
                  )}
                  {detailGroups.map((g, gi) => {
                    if (!g.groupId || g.entries.length === 1) {
                      return renderDetailEntry(g.entries[0], false, gi);
                    }
                    const isOpen = expandedDetailGroups.has(g.groupId);
                    const first = g.entries[0];
                    const groupTotal = g.total ?? g.entries.reduce((s, e) => s + e.amount, 0);
                    const baseDesc = first.description.replace(/\s*\(\d+ de \d+\)\s*$/, '').replace(/\s*\[.*?\]\s*$/, '');
                    return (
                      <React.Fragment key={g.groupId}>
                        <tr onClick={() => toggleDetailGroup(g.groupId!)}
                          className={`cursor-pointer border-b border-gray-50 transition-colors ${first.type === 'INCOME' ? 'bg-primary-50/30 hover:bg-primary-50/60' : 'bg-red-50/30 hover:bg-red-50/60'}`}>
                          <td className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-1 text-[10px]">
                              <span className="text-gray-400">{isOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}</span>
                              <span className={`font-semibold ${first.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
                                {first.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full font-medium">
                              {categoryLabels[first.category] || first.category}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-semibold mr-1.5">
                              <Layers size={9} /> Grupo · {g.entries.length}
                            </span>
                            <span className="text-gray-700">{baseDesc}</span>
                          </td>
                          <td className="px-3 py-2.5 text-center"><span className="text-gray-300 text-xs">—</span></td>
                          <td className={`px-3 py-2.5 text-right font-bold text-xs ${first.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
                            <span className="font-normal opacity-60 mr-0.5">{first.type === 'INCOME' ? '+' : '−'}</span>
                            S/ {groupTotal.toFixed(2)}
                          </td>
                        </tr>
                        {isOpen && g.entries.map(e => renderDetailEntry(e, true, `${g.groupId}-${e.id}`))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Modal>

      <WriteAccess><Modal isOpen={showCloseModal} onClose={() => setShowCloseModal(false)} title={`Cerrar caja — ${closeTarget?.date || ''}`}>
        {closeTarget && <CashCloseForm register={closeTarget} pending={closeRegister.isPending} onSubmit={async data => { await closeRegister.mutateAsync({ registerId: closeTarget.id, data }); setShowCloseModal(false); }} />}
      </Modal></WriteAccess>
    </div>
  );
}

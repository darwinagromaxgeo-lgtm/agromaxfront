import { WriteAccess } from '../../../shared/components/WriteAccess';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCashRegisters, useCashRegisterById, useCloseCashRegister } from '../hooks/useCashRegister';
import { Pagination } from '../../../shared/components/Pagination';
import { Modal } from '../../../shared/components/Modal';
import { History, Wallet, Lock, ArrowRightLeft, Eye, CalendarDays } from 'lucide-react';
import type { CashRegister } from '../../../shared/types';
import { getTodayDateString, getMonthRange } from '../../../shared/utils/date.util';
import { CashCloseForm } from '../components/CashCloseForm';
import { CashHistoryBreakdown, CashCountResult, CashMetric, money } from '../components/CashOverview';
import { CashHistoryMovements, cashHistoryTime } from '../components/CashHistoryMovements';
import { summarizeCash } from '../utils/cashSummary';
import { CashPageHeader } from '../components/CashPageHeader';
import { useAuth } from '../../../app/providers/AuthProvider';

const detailViews = [
  { key: 'sales', label: 'Ventas cobradas' },
  { key: 'movements', label: 'Todos los movimientos' },
  { key: 'summary', label: 'Resumen y arqueo' },
] as const;

const PAGE_SIZE = 31;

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
  const [detailView, setDetailView] = useState<typeof detailViews[number]['key']>('sales');

  // 31 per page: a whole calendar month fits, so the period totals cover every register of the month.
  const { data, isLoading, isError, refetch } = useCashRegisters({ page, limit: PAGE_SIZE, startDate: startDate || undefined, endDate: endDate || undefined });
  const { data: loadedDetail } = useCashRegisterById(selectedId);
  const closeRegister = useCloseCashRegister();

  const registers: CashRegister[] = data?.data || [];
  const detail: CashRegister | undefined = loadedDetail ?? registers.find(register => register.id === selectedId);
  const total = data?.total || 0;
  const today = getTodayDateString();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const lastWeekStart = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const setRange = (start: string, end: string) => { setStartDate(start); setEndDate(end); setPage(1); };

  const openDetail = (reg: CashRegister) => { setSelectedId(reg.id); setDetailView('sales'); setShowDetail(true); };
  const openClose = (reg: CashRegister) => { setCloseTarget(reg); setShowCloseModal(true); };

  const rows = registers.map(register => ({ register, summary: summarizeCash(register.openingBalance, register.entries) }));
  const periodSummary = rows.reduce((totals, { register, summary }) => ({
    income: totals.income + summary.income,
    expense: totals.expense + summary.expense,
    externalExpense: totals.externalExpense + summary.externalExpense,
    open: totals.open + Number(register.status === 'OPEN'),
  }), { income: 0, expense: 0, externalExpense: 0, open: 0 });
  return (
    <div>
      <CashPageHeader history branchName={selectedBranch?.name} />
      <nav aria-label="Secciones de caja" className="my-5 flex gap-2">
        <Link to="/cash-register" className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:border-primary-300 hover:text-primary-700"><Wallet size={15} />Hoy</Link>
        <span aria-current="page" className="flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"><History size={15} />Historial de Cajas</span>
      </nav>
      <section aria-label="Filtrar cajas por fecha" className="mb-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-bold text-gray-900">Elige un período</h2><p className="mt-1 text-xs text-gray-500">Revisa cada cierre y su arqueo de efectivo.</p></div><div className="flex flex-wrap gap-2">{[['Hoy', today, today], ['Ayer', yesterday, yesterday], ['Últimos 7 días', lastWeekStart, today], ['Mes actual', monthRange.start, monthRange.end]].map(([label, start, end]) => <button key={label} onClick={() => setRange(start, end)} className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${startDate === start && endDate === end ? 'border-primary-200 bg-primary-50 text-primary-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>{label}</button>)}</div></div>
        <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap sm:gap-4">
          <div className="min-w-0 sm:w-56"><label htmlFor="cash-history-from" className="mb-1.5 block text-xs font-semibold text-gray-600">Desde</label><input id="cash-history-from" type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(1); }} className="w-full min-w-0 rounded-xl border border-gray-200 px-2 py-2.5 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 sm:px-3" /></div>
          <div className="min-w-0 sm:w-56"><label htmlFor="cash-history-to" className="mb-1.5 block text-xs font-semibold text-gray-600">Hasta</label><input id="cash-history-to" type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setPage(1); }} className="w-full min-w-0 rounded-xl border border-gray-200 px-2 py-2.5 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 sm:px-3" /></div>
          {!isError && <p className="col-span-2 text-sm text-gray-600 sm:pb-2"><strong className="text-gray-900">{total}</strong> caja{total === 1 ? '' : 's'} encontrada{total === 1 ? '' : 's'}</p>}
        </div>
      </section>
      {!isLoading && !isError && registers.length > 0 && <div className="mb-2 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CashMetric label="Ingresos de caja" value={periodSummary.income} help="Cobros de todos los métodos" tone="income" icon="income" />
        <CashMetric label="Egresos de caja" value={periodSummary.expense} help="Pagos y retiros que afectan el saldo" tone="expense" icon="expense" />
        <CashMetric label="Pagado con otra caja o fondo" value={periodSummary.externalExpense} help="Egresos cubiertos con fondos externos" icon="expense" />
        <CashMetric label="Movimiento neto" value={periodSummary.income - periodSummary.expense} help="Ingresos menos egresos de caja, sin aperturas" tone="balance" />
      </div>}
      {!isLoading && !isError && registers.length > 0 && <p className="mb-5 text-xs leading-5 text-gray-500">{registers.length < total ? `Resumen de las ${registers.length} cajas de esta página (de ${total}). ` : (total === 1 ? 'Resumen de la caja del período. ' : `Resumen de las ${total} cajas del período. `)}{periodSummary.open} abierta{periodSummary.open === 1 ? '' : 's'}.</p>}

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
          <>
          <ul className="divide-y divide-gray-100 sm:hidden" aria-label="Cajas registradas">
            {rows.map(({ register: reg, summary }) => {
              const isOpen = reg.status === 'OPEN';
              const active = reg.entries.filter(e => !e.isDeleted).length;
              return <li key={reg.id} className={reg.date === today ? 'bg-primary-50/30' : ''}>
                <button type="button" onClick={() => openDetail(reg)} aria-label={`Ver detalle de la caja del ${formatDate(reg.date)}`} className="block w-full px-4 py-3.5 text-left active:bg-gray-50">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold capitalize text-gray-900">{formatDate(reg.date)}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${isOpen ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-600'}`}>{isOpen ? 'Abierta' : 'Cerrada'}</span>
                  </span>
                  <span className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-gray-600">
                    <span>Ingresos <strong className="tabular-nums text-primary-700">{money(summary.income)}</strong></span>
                    <span>Egresos <strong className="tabular-nums text-red-700">{money(summary.expense)}</strong></span>
                    <span>Esperado <strong className="tabular-nums text-gray-900">{money(reg.cashCount?.expectedAmount ?? summary.expectedCash)}</strong></span>
                    <span>{reg.cashCount ? <>Contado <strong className="tabular-nums text-gray-900">{money(reg.cashCount.countedAmount)}</strong></> : `${active} movimiento${active === 1 ? '' : 's'}`}</span>
                  </span>
                  <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary-700"><Eye size={13} />Ver ventas y arqueo</span>
                </button>
                {isOpen && reg.date !== today && <div className="px-4 pb-3"><WriteAccess><button onClick={() => openClose(reg)} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 text-sm font-semibold text-red-700 hover:bg-red-100"><Lock size={14} />Cerrar caja pendiente</button></WriteAccess></div>}
              </li>;
            })}
          </ul>
          <div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[830px]">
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
          </>
        )}
      </div>

      <div className="mt-4">
        <Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} onPageChange={setPage} />
      </div>

      <Modal
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
        title={detail ? `Caja del ${formatDate(detail.date)}` : 'Detalle de caja'}
        description={selectedBranch?.name && <p className="mt-1 text-sm text-gray-600">{selectedBranch.name}</p>}
        size="2xl"
      >
        {detail && <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600">
            <span className={`rounded-full px-2.5 py-1 font-semibold ${detail.status === 'CLOSED' ? 'bg-gray-100 text-gray-700' : 'bg-primary-50 text-primary-700'}`}>
              {detail.status === 'CLOSED' ? 'Cerrada' : 'Abierta'}
            </span>
            {detail.createdAt && <span>Apertura {cashHistoryTime(detail.createdAt)}</span>}
            {detail.closedAt && <span>Cierre {cashHistoryTime(detail.closedAt)}</span>}
            {detail.notes && !detail.cashCount && <span>{detail.notes}</span>}
          </div>
          <nav aria-label="Detalle de caja" className="flex flex-wrap gap-1 border-b border-gray-200">
            {detailViews.map(view => (
              <button key={view.key} type="button" onClick={() => setDetailView(view.key)} aria-pressed={detailView === view.key}
                className={`border-b-2 px-3 py-2 text-sm font-semibold ${detailView === view.key ? 'border-primary-600 text-primary-800' : 'border-transparent text-gray-600 hover:text-gray-900'}`}>
                {view.label}
              </button>
            ))}
          </nav>
          {detailView === 'summary'
            ? <>
                <CashHistoryBreakdown register={detail} summary={summarizeCash(detail.openingBalance, detail.entries)} />
                <CashCountResult register={detail} />
              </>
            : <CashHistoryMovements key={`${detail.id}:${detailView}`} register={detail} salesOnly={detailView === 'sales'} />}
        </div>}
      </Modal>

      <WriteAccess><Modal isOpen={showCloseModal} onClose={() => setShowCloseModal(false)} title={`Cerrar caja — ${closeTarget?.date || ''}`}>
        {closeTarget && <CashCloseForm register={closeTarget} pending={closeRegister.isPending} onSubmit={async data => { await closeRegister.mutateAsync({ registerId: closeTarget.id, data }); setShowCloseModal(false); }} />}
      </Modal></WriteAccess>
    </div>
  );
}

import { SelectField } from '../../../shared/components/SelectField';
import { WriteAccess, useAccountingReadOnly } from '../../../shared/components/WriteAccess';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCashRegisterToday, useOpenCashRegister, useAddCashEntry, useEditCashEntry, useDeleteCashEntry, useCloseCashRegister, useAdjustOpeningBalance } from '../hooks/useCashRegister';
import { usePaymentMethods } from '../../payment-methods/hooks/usePaymentMethods';
import { useRucLookup } from '../../../shared/hooks/useLookup';
import { useSupplierByRuc, useCreateSupplier } from '../../suppliers/hooks/useSuppliers';
import { Modal } from '../../../shared/components/Modal';
import { Wallet, TrendingUp, TrendingDown, Edit2, Trash2, Lock, History, ChevronDown, ChevronRight, Layers, Search, Loader2, SlidersHorizontal, Receipt, RefreshCw, Download, Filter, AlertTriangle } from 'lucide-react';
import type { CashRegister, CashRegisterEntry, PaymentMethod } from '../../../shared/types';
import { groupEntries } from '../utils/groupEntries';
import { CashOverview, cashCategoryLabels, money } from '../components/CashOverview';
import { CashCloseForm } from '../components/CashCloseForm';
import { entryPaymentMethod, cashMethodKey, isCashPaymentMethod, registerExpense, summarizeCash } from '../utils/cashSummary';
import { filterCashEntries, downloadMovements } from '../utils/cashMovements';
import { ExpenseFundingDetail, ExpenseFundingFields } from '../components/ExpenseFundingFields';
import { emptyExpenseFunding, expenseFundingDraft, expenseFundingPayload } from '../utils/expenseFunding';
import { CashPageHeader } from '../components/CashPageHeader';
import { useAuth } from '../../../app/providers/AuthProvider';

const isLinkedEntry = (entry: CashRegisterEntry | null) => !!entry && (!!entry.referenceId || ['SALE', 'CREDIT_PAYMENT'].includes(entry.category));
/** Ventas y abonos: el administrador puede corregir solo el método de pago; se replica en la operación de origen. */
const canCorrectMethod = (entry: CashRegisterEntry | null) => !!entry && ['SALE', 'CREDIT_PAYMENT'].includes(entry.category) && (!entry.referenceId || ['Sale', 'CreditAccount'].includes(entry.referenceType || ''));
const canEditEntry = (entry: CashRegisterEntry) => !isLinkedEntry(entry) || !entryPaymentMethod(entry) || canCorrectMethod(entry);

/** Which movement a correction or void affects, so the user never changes the wrong one. */
function EntryContext({ entry }: { entry: CashRegisterEntry | null }) {
  if (!entry) return null;
  const time = entry.createdAt ? new Date(entry.createdAt).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' }) : '';
  return <div aria-label="Movimiento seleccionado" className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
    <div className="flex items-start justify-between gap-3">
      <p className="min-w-0 break-words font-semibold text-gray-900">{entry.description.replace(/\s*\[.*?\]\s*$/, '')}</p>
      <p className={`shrink-0 font-bold tabular-nums ${entry.type === 'INCOME' ? 'text-primary-700' : 'text-red-700'}`}>{entry.type === 'INCOME' ? '+' : '−'} {money(entry.amount)}</p>
    </div>
    <p className="mt-1 text-xs text-gray-600">{[entry.type === 'INCOME' ? 'Ingreso' : 'Egreso', cashCategoryLabels[entry.category] || entry.category, entryPaymentMethod(entry) || 'Método sin identificar', time].filter(Boolean).join(' · ')}</p>
  </div>;
}

export function CashRegisterPage() {
  const readOnly = useAccountingReadOnly();
  const { selectedBranch, user } = useAuth();
  const isSeller = user?.role === 'VENDEDOR';
  const { data: register, isLoading, isError, refetch, isFetching, dataUpdatedAt } = useCashRegisterToday();
  const openCashRegister = useOpenCashRegister();
  const addEntry = useAddCashEntry();
  const editEntry = useEditCashEntry();
  const deleteEntryMutation = useDeleteCashEntry();
  const closeRegister = useCloseCashRegister();
  const adjustOpening = useAdjustOpeningBalance();

  const [openingAmount, setOpeningAmount] = useState(0);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ openingBalance: '', reason: '' });
  const [showFilters, setShowFilters] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeTarget, setCloseTarget] = useState<CashRegister | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<CashRegisterEntry | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const { data: methodsData } = usePaymentMethods();
  const paymentMethods: PaymentMethod[] = methodsData || [];
  const rucLookup = useRucLookup();
  const supplierByRuc = useSupplierByRuc();
  const createSupplier = useCreateSupplier();

  const [addForm, setAddForm] = useState({ type: 'INCOME', category: 'OTHER', description: '', amount: 0, voucherType: 'NONE', voucherSeries: '', voucherNumber: '', paymentMethodId: '', remisionSerie: '', remisionCorrelativo: '', remisionFecha: '', funding: emptyExpenseFunding });
  const [editForm, setEditForm] = useState({ amount: 0, reason: '', paymentMethodId: '', voucherType: 'NONE', voucherSeries: '', voucherNumber: '', funding: emptyExpenseFunding });
  const [deleteReason, setDeleteReason] = useState('');
  const [filters, setFilters] = useState({ search: '', type: '', category: '', method: '', showDeleted: false });
  const [rucInput, setRucInput] = useState('');
  const [rucFound, setRucFound] = useState('');
  const [rucLoading, setRucLoading] = useState(false);

  const selectedEntryIsLinked = isLinkedEntry(selectedEntry);
  const isClosed = register?.status === 'CLOSED';
  const entries: CashRegisterEntry[] = register?.entries || [];
  const activeEntries = entries.filter(e => !e.isDeleted);
  const summary = summarizeCash(register?.openingBalance || 0, entries);
  const availableCash = Math.max(0, summary.expectedCash);
  const addIsExpense = addForm.type === 'EXPENSE';
  const addIsCash = cashMethodKey(paymentMethods.find(method => method.id === addForm.paymentMethodId)?.name ?? '') === 'efectivo';
  const addFunding = addIsExpense ? expenseFundingPayload(addForm.funding, addForm.amount) : undefined;
  const invalidAddExpense = addIsExpense && (!addFunding || (addIsCash && addFunding.amountFromRegister > availableCash));
  const isManualExpenseEdit = selectedEntry?.type === 'EXPENSE' && !selectedEntryIsLinked;
  const editFunding = isManualExpenseEdit ? expenseFundingPayload(editForm.funding, editForm.amount) : undefined;
  const selectedMethod = selectedEntry ? entryPaymentMethod(selectedEntry) : '';
  const editMethod = paymentMethods.find(method => method.id === editForm.paymentMethodId)?.name ?? selectedMethod;
  const availableEditCash = availableCash + (selectedEntry?.type === 'EXPENSE' && cashMethodKey(selectedMethod) === 'efectivo' ? registerExpense(selectedEntry) : 0);
  const editedCashExpense = editFunding?.amountFromRegister ?? editForm.amount;
  const invalidEditExpense = isManualExpenseEdit && (
    ((!!editForm.funding.source || selectedEntry?.amountFromRegister != null) && !editFunding)
    || (cashMethodKey(editMethod) === 'efectivo' && Math.round(editedCashExpense * 100) > Math.round(availableEditCash * 100))
  );
  const filteredEntries = filterCashEntries(entries, filters);
  const filteredSummary = summarizeCash(0, filteredEntries);
  const hasFilters = !!(filters.search.trim() || filters.type || filters.category || filters.method || filters.showDeleted);
  const extraFilterCount = [filters.type, filters.category, filters.method, filters.showDeleted].filter(Boolean).length;
  const adjustAmount = Number(adjustForm.openingBalance);
  const validAdjust = adjustForm.openingBalance.trim() !== '' && Number.isFinite(adjustAmount) && adjustAmount >= 0 && Math.round(adjustAmount * 100) === adjustAmount * 100;
  const validDeleteReason = deleteReason.trim().length >= 5;

  const openAddIncome = () => { setAddForm({ type: 'INCOME', category: 'OTHER', description: '', amount: 0, voucherType: 'NONE', voucherSeries: '', voucherNumber: '', paymentMethodId: '', remisionSerie: '', remisionCorrelativo: '', remisionFecha: '', funding: emptyExpenseFunding }); setShowAddModal(true); };
  const openAddExpense = () => { setAddForm({ type: 'EXPENSE', category: 'OPERATING_EXPENSE', description: '', amount: 0, voucherType: 'NONE', voucherSeries: '', voucherNumber: '', paymentMethodId: paymentMethods.find(pm => isCashPaymentMethod(pm) && pm.isActive)?.id || '', remisionSerie: '', remisionCorrelativo: '', remisionFecha: '', funding: emptyExpenseFunding }); setRucInput(''); setRucFound(''); setShowAddModal(true); };
  const openEdit = (entry: CashRegisterEntry) => { setSelectedEntry(entry); setEditForm({ amount: entry.amount, reason: '', paymentMethodId: entry.paymentMethodId || '', voucherType: entry.voucherType || 'NONE', voucherSeries: entry.voucherSeries || '', voucherNumber: entry.voucherNumber || '', funding: expenseFundingDraft(entry) }); setShowEditModal(true); };
  const openDelete = (entry: CashRegisterEntry) => { setSelectedEntry(entry); setDeleteReason(''); setShowDeleteModal(true); };

  const handleRucLookup = async () => {
    const ruc = rucInput.trim();
    if (ruc.length !== 11) return;
    setRucLoading(true);
    if (!isSeller) try {
      const local = await supplierByRuc.mutateAsync(ruc);
      if (local) { setRucFound(local.businessName); setAddForm((prev) => ({ ...prev, description: local.businessName })); setRucLoading(false); return; }
    } catch { /* not found locally */ }
    try {
      const result = await rucLookup.mutateAsync(ruc);
      if (result?.razonSocial) {
        if (!isSeller) await createSupplier.mutateAsync({ ruc, businessName: result.razonSocial, address: result.direccion || '' });
        setRucFound(result.razonSocial);
        setAddForm((prev) => ({ ...prev, description: result.razonSocial }));
      }
    } catch { } finally { setRucLoading(false); }
  };

  const handleOpen = async (e: React.FormEvent) => { e.preventDefault(); try { await openCashRegister.mutateAsync({ openingBalance: openingAmount }); } catch { /* el aviso ya se mostró */ } };
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidAddExpense) return;
    const { remisionSerie, remisionCorrelativo, remisionFecha, funding: _funding, ...rest } = addForm;
    const hasRemision = addForm.type === 'EXPENSE' && addForm.voucherType === 'FACTURA' && remisionSerie && remisionCorrelativo && remisionFecha;
    try {
      await addEntry.mutateAsync({ registerId: register.id, data: { ...rest, ...addFunding, description: rest.description.trim(), ...(hasRemision ? { remisionGuia: { serie: remisionSerie, correlativo: remisionCorrelativo, fecha: remisionFecha } } : {}) } });
      setShowAddModal(false);
    } catch { /* el aviso ya se mostró */ }
  };
  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidEditExpense) return;
    const { voucherType, voucherSeries, voucherNumber, funding: _funding, ...paymentEdit } = editForm;
    try {
      await editEntry.mutateAsync({ registerId: register.id, entryId: selectedEntry!.id, data: {
        ...paymentEdit,
        amount: selectedEntryIsLinked ? selectedEntry!.amount : editForm.amount,
        paymentMethodId: editForm.paymentMethodId || undefined,
        ...(!selectedEntryIsLinked ? { voucherType, voucherSeries, voucherNumber } : {}),
        ...editFunding,
      } });
      setShowEditModal(false);
    } catch { /* el aviso ya se mostró */ }
  };
  const handleDelete = async (e: React.FormEvent) => { e.preventDefault(); if (!validDeleteReason) return; try { await deleteEntryMutation.mutateAsync({ registerId: register.id, entryId: selectedEntry!.id, data: { reason: deleteReason.trim() } }); setShowDeleteModal(false); } catch { /* el aviso ya se mostró */ } };
  const categoryLabels = cashCategoryLabels;
  const groupedRows = useMemo(() => groupEntries([...filteredEntries].reverse()), [entries, filters]);

  // ── Entry row ──────────────────────────────────────────────────────────────
  const renderEntryRow = (entry: CashRegisterEntry, nested: boolean, key: React.Key) => (
    <tr key={key} className={`border-b border-gray-50 transition-colors
      ${entry.isDeleted ? 'opacity-40 bg-red-50/30' : entry.type === 'INCOME' ? 'hover:bg-primary-50/40' : 'hover:bg-red-50/40'}
      ${nested ? 'bg-gray-50/40' : ''}`}>
      <td className={`px-4 py-3 ${nested ? 'pl-10' : ''}`}>
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold
          ${entry.type === 'INCOME' ? 'bg-primary-100 text-primary-700' : 'bg-red-100 text-red-700'}`}>
          {entry.type === 'INCOME' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
          {entry.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
        </span>
        {entry.createdAt && (
          <div className="text-[10px] text-gray-400 mt-1 font-mono">
            {new Date(entry.createdAt).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' })}
          </div>
        )}
      </td>
      <td className="px-4 py-3">
        <span className="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-medium">
          {categoryLabels[entry.category] || entry.category}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="text-sm text-gray-700 leading-snug">
          {entry.description.replace(/\s*\[.*?\]\s*$/, '')}
          {entry.referenceId && <div className="mt-1 text-xs text-gray-500">Referencia: <span className="font-mono" title={entry.referenceId}>{entry.referenceId.slice(-8)}</span> · <Link className="font-semibold text-primary-700 hover:underline" to={entry.referenceType === 'Sale' ? '/sales' : '/credits'}>{entry.referenceType === 'Sale' ? 'Ver ventas' : 'Ver créditos'}</Link></div>}
        </div>
        <ExpenseFundingDetail entry={entry} />
        {entry.isDeleted && <div className="text-xs text-red-500 mt-0.5 font-medium">✕ Anulado: {entry.deleteReason}</div>}
        {!entry.isDeleted && entry.editHistory?.length > 0 && (
          <div className="text-[10px] text-blue-500 mt-0.5">Editado {entry.editHistory.length}×</div>
        )}
      </td>
      <td className="px-4 py-3">
        {(() => {
          const method = entryPaymentMethod(entry);
          return method
            ? <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{method}</span>
            : <span className="text-amber-700 text-xs">Sin identificar</span>;
        })()}
      </td>
      <td className={`px-4 py-3 text-right font-bold ${entry.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
        <span className="text-xs font-normal opacity-60 mr-0.5">{entry.type === 'INCOME' ? '+' : '−'}</span>
        S/ {entry.amount.toFixed(2)}
      </td>
      <td className="px-4 py-3 text-center">
        {entry.voucherType === 'BOLETA' ? (
          <div className="inline-flex flex-col items-center gap-0.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-700">Boleta</span>
            {entry.voucherSeries && entry.voucherNumber && <span className="text-[10px] text-gray-400 font-mono">{entry.voucherSeries}-{entry.voucherNumber}</span>}
          </div>
        ) : entry.voucherType === 'FACTURA' ? (
          <div className="inline-flex flex-col items-center gap-0.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700">Factura</span>
            {entry.voucherSeries && entry.voucherNumber && <span className="text-[10px] text-gray-400 font-mono">{entry.voucherSeries}-{entry.voucherNumber}</span>}
            {entry.remisionGuia && (
              <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 mt-0.5 font-medium">
                G.R. {entry.remisionGuia.serie}-{entry.remisionGuia.correlativo}
              </span>
            )}
          </div>
        ) : <span className="text-gray-300 text-xs">—</span>}
      </td>
      {!isClosed && (
        <td className="px-4 py-3">
          {!entry.isDeleted && !nested && (
            <div className="flex gap-1 justify-center">
              {canEditEntry(entry) && <WriteAccess excludeRoles={['VENDEDOR']}><button onClick={() => openEdit(entry)} title="Editar" aria-label={isLinkedEntry(entry) ? 'Cambiar método de pago' : 'Editar movimiento'}
                className="grid h-9 w-9 place-items-center rounded-lg text-blue-500 transition-colors hover:bg-blue-50 hover:text-blue-700">
                <Edit2 size={15} />
              </button></WriteAccess>}
              <WriteAccess excludeRoles={['VENDEDOR']}><button disabled={!!entry.referenceId} onClick={() => openDelete(entry)} title={entry.referenceId ? 'Revisa este cobro desde Ventas o Créditos' : 'Anular movimiento manual'}
                className="grid h-9 w-9 place-items-center rounded-lg text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30">
                <Trash2 size={15} />
              </button></WriteAccess>
            </div>
          )}
        </td>
      )}
    </tr>
  );

  // ── Mobile entry card ─────────────────────────────────────────────────────
  const renderEntryCard = (entry: CashRegisterEntry, nested: boolean, key: React.Key) => (
    <div key={key} className={`px-4 py-3.5 transition-colors
      ${entry.isDeleted ? 'opacity-40 bg-red-50/30' : entry.type === 'INCOME' ? 'hover:bg-primary-50/30' : 'hover:bg-red-50/30'}
      ${nested ? 'border-l-4 border-gray-200 bg-gray-50/50 pl-5' : ''}`}>
      {/* Tipo + categoría + hora + monto */}
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center flex-wrap gap-1.5">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold
            ${entry.type === 'INCOME' ? 'bg-primary-100 text-primary-700' : 'bg-red-100 text-red-700'}`}>
            {entry.type === 'INCOME' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
            {entry.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
          </span>
          <span className="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-medium">
            {categoryLabels[entry.category] || entry.category}
          </span>
          {entry.createdAt && (
            <span className="text-[10px] text-gray-400 font-mono">
              {new Date(entry.createdAt).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
        <span className={`text-sm font-bold tabular-nums flex-shrink-0 ${entry.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
          <span className="text-xs font-normal opacity-60 mr-0.5">{entry.type === 'INCOME' ? '+' : '−'}</span>
          S/ {entry.amount.toFixed(2)}
        </span>
      </div>
      {/* Descripción */}
      <div className="text-sm text-gray-700 leading-snug mb-2">
        {entry.description.replace(/\s*\[.*?\]\s*$/, '')}
          {entry.referenceId && <div className="mt-1 text-xs text-gray-500">Referencia: <span className="font-mono" title={entry.referenceId}>{entry.referenceId.slice(-8)}</span> · <Link className="font-semibold text-primary-700 hover:underline" to={entry.referenceType === 'Sale' ? '/sales' : '/credits'}>{entry.referenceType === 'Sale' ? 'Ver ventas' : 'Ver créditos'}</Link></div>}
        {entry.isDeleted && <span className="text-xs text-red-500 ml-1.5 font-medium">✕ {entry.deleteReason}</span>}
        {!entry.isDeleted && entry.editHistory?.length > 0 && (
          <span className="text-[10px] text-blue-500 ml-1.5">Editado {entry.editHistory.length}×</span>
        )}
        <ExpenseFundingDetail entry={entry} />
      </div>
      {/* Método + comprobante + acciones */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(() => { const method = entryPaymentMethod(entry); return method ? <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{method}</span> : null; })()}
          {entry.voucherType === 'BOLETA' && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-700">
              Boleta{entry.voucherSeries && entry.voucherNumber ? ` ${entry.voucherSeries}-${entry.voucherNumber}` : ''}
            </span>
          )}
          {entry.voucherType === 'FACTURA' && (
            <>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700">
                Factura{entry.voucherSeries && entry.voucherNumber ? ` ${entry.voucherSeries}-${entry.voucherNumber}` : ''}
              </span>
              {entry.remisionGuia && (
                <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 font-medium">
                  G.R. {entry.remisionGuia.serie}-{entry.remisionGuia.correlativo}
                </span>
              )}
            </>
          )}
        </div>
        {!isClosed && !entry.isDeleted && !nested && (
          <div className="flex gap-1 flex-shrink-0">
            {canEditEntry(entry) && <WriteAccess excludeRoles={['VENDEDOR']}><button onClick={() => openEdit(entry)} title="Editar" aria-label={isLinkedEntry(entry) ? 'Cambiar método de pago' : 'Editar movimiento'}
              className="grid h-10 w-10 place-items-center rounded-lg text-blue-500 transition-colors hover:bg-blue-50 hover:text-blue-700">
              <Edit2 size={16} />
            </button></WriteAccess>}
            <WriteAccess excludeRoles={['VENDEDOR']}><button disabled={!!entry.referenceId} title={entry.referenceId ? 'Revisa este cobro desde Ventas o Créditos' : 'Anular movimiento manual'} onClick={() => openDelete(entry)}
              className="grid h-10 w-10 place-items-center rounded-lg text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30">
              <Trash2 size={16} />
            </button></WriteAccess>
          </div>
        )}
      </div>
    </div>
  );

  // ── Loading ────────────────────────────────────────────────────────────────
  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
    </div>
  );

  if (isError) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-900">No se pudo cargar Caja. <button onClick={() => void refetch()} className="font-bold underline">Volver a intentar</button></div>;

  // ── Apertura ──────────────────────────────────────────────────────────────
  if (!register) {
    return <div className="space-y-6">
      <CashPageHeader branchName={selectedBranch?.name} />
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="grid lg:grid-cols-2">
          <div className="p-6 sm:p-10">
            <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-primary-50 text-primary-700"><Wallet size={28} /></div>
            <h2 className="text-2xl font-bold text-gray-950">{readOnly ? 'No hay caja abierta' : 'Comienza el día'}</h2>
            <p className="mb-6 mt-2 max-w-md text-sm leading-6 text-gray-600">{readOnly ? 'Puedes consultar los movimientos y arqueos anteriores en el historial.' : 'Cuenta el efectivo con el que empiezas e ingresa el monto para abrir la caja de tu sucursal.'}</p>
            <WriteAccess><form onSubmit={handleOpen} className="max-w-sm space-y-4">
              <label htmlFor="cash-opening-amount" className="block text-sm font-semibold text-gray-700">Efectivo inicial (S/)</label>
              <div className="relative"><span className="absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-gray-500">S/</span>
                <input id="cash-opening-amount" type="number" min="0" step="0.01" value={openingAmount || ''} onChange={e => setOpeningAmount(parseFloat(e.target.value) || 0)} className="w-full rounded-xl border border-gray-300 py-3 pl-11 pr-4 text-2xl font-bold tabular-nums text-gray-950 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100" placeholder="0.00" />
              </div>
              <p className="text-xs leading-5 text-gray-500">Solo billetes y monedas. Los pagos digitales se registran por separado.</p>
              <button type="submit" disabled={openCashRegister.isPending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 py-3.5 font-semibold text-white shadow-sm hover:bg-primary-700 disabled:opacity-50"><Wallet size={18} />{openCashRegister.isPending ? 'Abriendo...' : 'Abrir Caja'}</button>
            </form></WriteAccess>
            <Link to="/cash-register/history" className="mt-6 inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 hover:border-primary-300 hover:bg-primary-50"><History size={16} />Ver historial de cajas</Link>
          </div>
          <div className="flex flex-col justify-center bg-gradient-to-br from-primary-600 via-primary-700 to-emerald-800 p-6 text-white sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-primary-100">Tu caja, en orden</p>
            <h3 className="mb-6 mt-3 text-2xl font-bold leading-tight">Desde la apertura<br />hasta el cuadre del día.</h3>
            <ol className="space-y-5">{[['01', 'Registra la apertura', 'El efectivo inicial queda como punto de partida.'], ['02', 'Consulta tus movimientos', 'Revisa cobros, gastos y cada método de pago.'], ['03', 'Cuenta y cierra', 'Compara el efectivo contado y registra el arqueo.']].map(([number, title, detail]) => <li key={number} className="flex items-start gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/15 text-xs font-bold">{number}</span><div><p className="text-sm font-bold">{title}</p><p className="mt-1 text-xs leading-5 text-white/90">{detail}</p></div></li>)}</ol>
          </div>
        </div>
      </div>
    </div>;
  }

  return (
    <div className="space-y-5">
      <CashPageHeader branchName={selectedBranch?.name} actions={<div className="flex items-center gap-3"><span className="text-xs text-gray-500">Actualizado {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' }) : '—'}</span><button onClick={() => void refetch()} disabled={isFetching} className="flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />Actualizar</button></div>} />
      <nav aria-label="Secciones de caja" className="flex gap-2">
        <span aria-current="page" className="flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"><Wallet size={15} />Hoy</span>
        <Link to="/cash-register/history" className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:border-primary-300 hover:text-primary-700"><History size={15} />Historial de Cajas</Link>
      </nav>
      {isClosed && <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        <p><strong>La caja de hoy ya está cerrada.</strong> Hasta mañana no se pueden registrar ventas al contado, cobros de créditos ni movimientos de caja. El arqueo queda disponible en el historial.</p>
      </div>}
      <CashOverview register={register} actions={!isClosed ? <div className="flex flex-wrap gap-2">
        <WriteAccess><button onClick={openAddIncome} className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-primary-800 hover:bg-primary-50"><TrendingUp size={16} />Ingreso</button></WriteAccess>
        <WriteAccess><button onClick={openAddExpense} className="flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/20"><TrendingDown size={16} />Egreso</button></WriteAccess>
        <WriteAccess excludeRoles={['VENDEDOR']}><button onClick={() => { setAdjustForm({ openingBalance: String(register.openingBalance || 0), reason: '' }); setShowAdjustModal(true); }} className="flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/20"><SlidersHorizontal size={16} />Ajuste</button></WriteAccess>
        <WriteAccess><button onClick={() => { setCloseTarget(register); setShowCloseModal(true); }} className="flex items-center gap-1.5 rounded-xl bg-gray-950/40 px-3 py-2.5 text-sm font-bold text-white hover:bg-gray-950/60"><Lock size={16} />Cerrar Caja</button></WriteAccess>
      </div> : undefined} />
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Filtros de movimientos">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-bold text-gray-900">Encuentra un movimiento</h2><p className="mt-1 text-xs text-gray-500">Busca por producto, descripción o referencia.</p></div><button onClick={() => downloadMovements(filteredEntries, register.date)} disabled={!filteredEntries.length} className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><Download size={15} />Descargar Excel</button></div>
        <button type="button" onClick={() => setShowFilters(open => !open)} aria-expanded={showFilters} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 lg:hidden">
          <Filter size={15} />{showFilters ? 'Ocultar filtros' : 'Filtrar por tipo, origen o método'}{extraFilterCount > 0 && <span className="rounded-full bg-primary-600 px-2 py-0.5 text-[11px] text-white">{extraFilterCount}</span>}
        </button>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-semibold text-gray-600">Buscar movimiento<input value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} placeholder="Producto, descripción, referencia…" className="mt-1.5 w-full rounded-xl border border-gray-200 p-2.5 text-sm font-normal outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100" /></label>
          <label className={`${showFilters ? 'block' : 'hidden'} text-xs font-semibold text-gray-600 lg:block`}>Tipo<SelectField value={filters.type} onChange={e => setFilters({ ...filters, type: e.target.value })} className="mt-1.5 w-full rounded-xl border border-gray-200 p-2.5 text-sm font-normal"><option value="">Ingresos y egresos</option><option value="INCOME">Ingresos</option><option value="EXPENSE">Egresos</option></SelectField></label>
          <label className={`${showFilters ? 'block' : 'hidden'} text-xs font-semibold text-gray-600 lg:block`}>Origen / categoría<SelectField value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })} className="mt-1.5 w-full rounded-xl border border-gray-200 p-2.5 text-sm font-normal"><option value="">Todos</option>{Object.entries(categoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</SelectField></label>
          <label className={`${showFilters ? 'block' : 'hidden'} text-xs font-semibold text-gray-600 lg:block`}>Método de pago<SelectField value={filters.method} onChange={e => setFilters({ ...filters, method: e.target.value })} className="mt-1.5 w-full rounded-xl border border-gray-200 p-2.5 text-sm font-normal"><option value="">Todos</option>{summary.methods.map(method => <option key={method.key} value={method.key || '__unknown'}>{method.name}</option>)}</SelectField></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
          <label className={`${showFilters ? 'flex' : 'hidden'} min-h-10 items-center gap-2 text-sm text-gray-600 lg:flex`}><input type="checkbox" checked={filters.showDeleted} onChange={e => setFilters({ ...filters, showDeleted: e.target.checked })} />Mostrar anulados</label>
          <span className="text-xs text-gray-500">{filteredEntries.length} de {entries.length} movimientos · El resumen superior incluye todos los activos.</span>
          {hasFilters && <button onClick={() => setFilters({ search: '', type: '', category: '', method: '', showDeleted: false })} className="rounded-lg px-3 py-2 text-xs font-bold text-primary-700 hover:bg-primary-50">Limpiar filtros</button>}
        </div>
        {hasFilters && <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-primary-100 bg-primary-50/60 px-3 py-2.5 text-xs"><span className="font-semibold text-gray-600">Activos de esta vista</span><span className="font-bold tabular-nums text-primary-700">Ingresos {money(filteredSummary.income)}</span><span className="font-bold tabular-nums text-rose-700">Egresos de caja {money(filteredSummary.expense)}</span>{filteredSummary.externalExpense > 0 && <span className="font-bold text-indigo-700">De otra caja {money(filteredSummary.externalExpense)}</span>}<span className="font-bold tabular-nums text-gray-900">Neto {money(filteredSummary.balance)}</span></div>}
      </section>

      {/* Entries table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Table header row */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 bg-gray-50/60">
          <div className="flex items-center gap-2">
            <Receipt size={15} className="text-gray-400" />
            <span className="text-sm font-semibold text-gray-600">Movimientos</span>
            {activeEntries.length > 0 && (
              <span className="px-2 py-0.5 bg-gray-200 text-gray-600 text-[11px] font-semibold rounded-full">{activeEntries.length}</span>
            )}
          </div>
          {entries.some(e => e.isDeleted) && (
            <span className="text-[11px] text-red-400 font-medium">{entries.filter(e => e.isDeleted).length} anulado(s)</span>
          )}
        </div>

        {/* ── Mobile: tarjetas ───────────────────────────────────────────── */}
        <div className="lg:hidden divide-y divide-gray-100">
          {filteredEntries.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <Receipt size={36} className="mx-auto mb-2 text-gray-200" />
              <p className="text-sm text-gray-400">No hay movimientos que coincidan</p>
              {!isClosed && (
                <div className="flex items-center justify-center gap-2 mt-3">
                  <WriteAccess><button onClick={openAddIncome} className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700">+ Ingreso</button></WriteAccess>
                  <WriteAccess><button onClick={openAddExpense} className="px-3 py-1.5 bg-red-500 text-white rounded-lg text-xs font-medium hover:bg-red-600">+ Egreso</button></WriteAccess>
                </div>
              )}
            </div>
          ) : groupedRows.map((group, gi) => {
            const isGroup = !!group.groupId && group.entries.length > 1;
            if (!isGroup) return renderEntryCard(group.entries[0], false, gi);

            const isOpen = expandedGroups.has(group.groupId!);
            const first = group.entries[0];
            const total = group.total ?? group.entries.reduce((s, e) => s + e.amount, 0);
            const baseDesc = first.description.replace(/\s*\(\d+ de \d+\)\s*$/, '').replace(/\s*\[.*?\]\s*$/, '');
            const groupMethod = [...new Set(group.entries.map(entryPaymentMethod).filter(Boolean))].join(' + ');
            const toggle = () => setExpandedGroups(prev => { const next = new Set(prev); next.has(group.groupId!) ? next.delete(group.groupId!) : next.add(group.groupId!); return next; });

            return (
              <React.Fragment key={group.groupId}>
                <div
                  onClick={toggle}
                  className={`px-4 py-3.5 cursor-pointer transition-colors ${first.type === 'INCOME' ? 'bg-primary-50/40 active:bg-primary-50/70' : 'bg-red-50/40 active:bg-red-50/70'}`}>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold
                        ${first.type === 'INCOME' ? 'bg-primary-100 text-primary-700' : 'bg-red-100 text-red-700'}`}>
                        {isOpen ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                        {first.type === 'INCOME' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                        {first.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
                      </span>
                      <span className="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-medium">
                        {categoryLabels[first.category] || first.category}
                      </span>
                    </div>
                    <span className={`text-sm font-bold tabular-nums flex-shrink-0 ${first.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
                      <span className="text-xs font-normal opacity-60 mr-0.5">{first.type === 'INCOME' ? '+' : '−'}</span>
                      S/ {total.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 text-[11px] font-semibold">
                      <Layers size={10} /> Grupo · {group.entries.length} cuentas
                    </span>
                    <span className="text-sm text-gray-700 truncate">{baseDesc}</span>
                  </div>
                  {groupMethod && (
                    <div className="mt-1.5">
                      <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{groupMethod}</span>
                    </div>
                  )}
                </div>
                {isOpen && group.entries.map((e) => renderEntryCard(e, true, `${group.groupId}-${e.id}`))}
              </React.Fragment>
            );
          })}
        </div>

        {/* ── Desktop: tabla ─────────────────────────────────────────────── */}
        <div className="hidden lg:block">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Tipo</th>
                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Categoría</th>
                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Descripción</th>
                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Método</th>
                <th className="px-4 py-3 text-right text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Monto</th>
                <th className="px-4 py-3 text-center text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Comprobante</th>
                {!isClosed && <th className="px-4 py-3 text-center text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {groupedRows.map((group, gi) => {
                const isGroup = !!group.groupId && group.entries.length > 1;
                if (!isGroup) return renderEntryRow(group.entries[0], false, gi);

                const isOpen = expandedGroups.has(group.groupId!);
                const first = group.entries[0];
                const total = group.total ?? group.entries.reduce((s, e) => s + e.amount, 0);
                const baseDesc = first.description.replace(/\s*\(\d+ de \d+\)\s*$/, '').replace(/\s*\[.*?\]\s*$/, '');
                const groupMethod = [...new Set(group.entries.map(entryPaymentMethod).filter(Boolean))].join(' + ');

                return (
                  <React.Fragment key={group.groupId}>
                    <tr
                      onClick={() => setExpandedGroups(prev => { const next = new Set(prev); next.has(group.groupId!) ? next.delete(group.groupId!) : next.add(group.groupId!); return next; })}
                      className={`cursor-pointer border-b border-gray-50 transition-colors ${first.type === 'INCOME' ? 'bg-primary-50/30 hover:bg-primary-50/60' : 'bg-red-50/30 hover:bg-red-50/60'}`}>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5">
                          <span className="text-gray-400">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${first.type === 'INCOME' ? 'bg-primary-100 text-primary-700' : 'bg-red-100 text-red-700'}`}>
                            {first.type === 'INCOME' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                            {first.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-medium">
                          {categoryLabels[first.category] || first.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 text-[11px] font-semibold mr-2">
                          <Layers size={10} /> Grupo · {group.entries.length} cuentas
                        </span>
                        <span className="text-sm text-gray-700">{baseDesc}</span>
                      </td>
                      <td className="px-4 py-3">
                        {groupMethod ? <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{groupMethod}</span> : <span className="text-gray-300 text-xs">—</span>}
                      </td>
                      <td className={`px-4 py-3 text-right font-bold text-sm ${first.type === 'INCOME' ? 'text-primary-700' : 'text-red-600'}`}>
                        <span className="text-xs font-normal opacity-60 mr-0.5">{first.type === 'INCOME' ? '+' : '−'}</span>
                        S/ {total.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-center"><span className="text-gray-300 text-xs">—</span></td>
                      {!isClosed && <td className="px-4 py-3" />}
                    </tr>
                    {isOpen && group.entries.map((e) => renderEntryRow(e, true, `${group.groupId}-${e.id}`))}
                  </React.Fragment>
                );
              })}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={isClosed ? 6 : 7} className="px-4 py-16 text-center">
                    <Receipt size={36} className="mx-auto mb-2 text-gray-200" />
                    <p className="text-sm text-gray-400">No hay movimientos que coincidan</p>
                    {!isClosed && (
                      <div className="flex items-center justify-center gap-2 mt-3">
                        <WriteAccess><button onClick={openAddIncome} className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700">+ Ingreso</button></WriteAccess>
                        <WriteAccess><button onClick={openAddExpense} className="px-3 py-1.5 bg-red-500 text-white rounded-lg text-xs font-medium hover:bg-red-600">+ Egreso</button></WriteAccess>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modals ── */}

      <WriteAccess>
      <Modal isOpen={showAddModal} onClose={() => { setShowAddModal(false); setRucInput(''); setRucFound(''); }}
        title={addForm.type === 'INCOME' ? 'Nuevo Ingreso' : 'Nuevo Egreso'}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold ${addForm.type === 'INCOME' ? 'bg-primary-50 text-primary-700 border border-primary-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
            {addForm.type === 'INCOME' ? <><TrendingUp size={15} /> Registrando un ingreso</> : <><TrendingDown size={15} /> Registrando un egreso</>}
          </div>
          <div><label className="mb-1 block text-sm font-medium text-gray-700">Motivo del movimiento</label>
            <SelectField aria-label="Motivo del movimiento" value={addForm.category} onChange={e => setAddForm({ ...addForm, category: e.target.value })} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm">
              {(addForm.type === 'INCOME' ? ['OTHER', 'CAPITAL_CONTRIBUTION'] : isSeller ? ['OPERATING_EXPENSE', 'WITHDRAWAL', 'OTHER'] : ['OPERATING_EXPENSE', 'WITHDRAWAL', 'PURCHASE', 'OTHER']).map(category => <option key={category} value={category}>{categoryLabels[category]}</option>)}
            </SelectField>
            <p className="mt-1 text-xs text-gray-500">Registra las ventas en POS y los abonos en Créditos para mantener sus saldos vinculados.</p>
          </div>
          <div><label htmlFor="cash-entry-amount" className="block text-sm font-medium text-gray-700 mb-1">Monto (S/)</label>
            <input id="cash-entry-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={addForm.amount || ''} onChange={e => setAddForm({ ...addForm, amount: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" required /></div>
          <div><label htmlFor="cash-entry-description" className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <input id="cash-entry-description" value={addForm.description} onChange={e => setAddForm({ ...addForm, description: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" required /></div>
          {(
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Método de pago (obligatorio)</label>
              {paymentMethods.length === 0 ? <p className="text-sm text-gray-400">Cargando...</p> : (
                <div className="flex flex-wrap gap-2">
                  {paymentMethods.filter(pm => pm.isActive).map((pm: { id: string; name: string }) => (
                    <button key={pm.id} type="button" onClick={() => setAddForm({ ...addForm, paymentMethodId: pm.id })}
                      className={`min-h-10 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${addForm.paymentMethodId === pm.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-300 hover:border-primary-400'}`}>
                      {pm.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {addIsExpense && <ExpenseFundingFields value={addForm.funding} amount={addForm.amount} onChange={funding => setAddForm(prev => ({ ...prev, funding }))} availableCash={addIsCash ? availableCash : undefined} nonCashMethod={!!addForm.paymentMethodId && !addIsCash} />}
          <fieldset className="space-y-4 rounded-xl border border-dashed border-gray-200 p-3.5">
            <legend className="px-1 text-sm font-semibold text-gray-700">Sustento <span className="text-xs font-normal text-gray-400">(opcional)</span></legend>
          {addForm.type === 'EXPENSE' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Empresa por RUC <span className="text-gray-400 font-normal text-xs">(opcional)</span></label>
              <div className="flex gap-2">
                <input value={rucInput} onChange={e => { setRucInput(e.target.value.replace(/\D/g, '').slice(0, 11)); setRucFound(''); }}
                  inputMode="numeric" className="w-36 min-h-10 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="RUC (11 dígitos)" maxLength={11} />
                <button type="button" onClick={handleRucLookup} disabled={rucInput.length !== 11 || rucLoading}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1 text-sm font-medium">
                  {rucLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Buscar
                </button>
                {rucFound && <div className="flex-1 min-w-0 px-3 py-2 bg-primary-50 border border-primary-200 rounded-lg text-sm text-primary-800 font-medium truncate">{rucFound}</div>}
              </div>
            </div>
          )}
          <div>
            <p className="mb-1 block text-sm font-medium text-gray-700">Documento de sustento</p>
            <p className="mb-2 text-xs text-gray-500">Esta opción no emite ni modifica comprobantes de venta.</p>
            <div className="flex gap-2">
              {[{ value: 'NONE', label: 'Ninguno' }, { value: 'BOLETA', label: 'Boleta' }, { value: 'FACTURA', label: 'Factura' }].map(opt => (
                <button key={opt.value} type="button" onClick={() => setAddForm({ ...addForm, voucherType: opt.value, voucherSeries: '', voucherNumber: '' })}
                  className={`min-h-10 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${addForm.voucherType === opt.value
                    ? opt.value === 'BOLETA' ? 'bg-primary-600 text-white border-primary-600'
                      : opt.value === 'FACTURA' ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-gray-600 text-white border-gray-600'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {(addForm.voucherType === 'BOLETA' || addForm.voucherType === 'FACTURA') && (
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Serie</label>
                <input value={addForm.voucherSeries} onChange={e => setAddForm({ ...addForm, voucherSeries: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="B001" maxLength={4} required /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Correlativo</label>
                <input value={addForm.voucherNumber} onChange={e => setAddForm({ ...addForm, voucherNumber: e.target.value.replace(/\D/g, '').slice(0, 8) })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="00000001" required /></div>
            </div>
          )}
          {addForm.type === 'EXPENSE' && addForm.voucherType === 'FACTURA' && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-700 mb-2">Guía de Remisión <span className="font-normal text-amber-500">(opcional)</span></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-medium text-gray-600 mb-1">Serie</label>
                  <input value={addForm.remisionSerie} onChange={e => setAddForm({ ...addForm, remisionSerie: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm bg-white" placeholder="T001" maxLength={4} /></div>
                <div><label className="block text-xs font-medium text-gray-600 mb-1">Correlativo</label>
                  <input value={addForm.remisionCorrelativo} onChange={e => setAddForm({ ...addForm, remisionCorrelativo: e.target.value.replace(/\D/g, '').slice(0, 8) })} className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm bg-white" placeholder="00000001" /></div>
              </div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Fecha</label>
                <input type="date" value={addForm.remisionFecha} onChange={e => setAddForm({ ...addForm, remisionFecha: e.target.value })} className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm bg-white" /></div>
            </div>
          )}
          </fieldset>
          <button type="submit" disabled={addEntry.isPending || !addForm.paymentMethodId || !addForm.description.trim() || invalidAddExpense}
            className={`w-full py-2.5 text-white rounded-xl font-semibold disabled:opacity-50 transition-colors ${addForm.type === 'INCOME' ? 'bg-primary-600 hover:bg-primary-700' : 'bg-red-500 hover:bg-red-600'}`}>
            {addEntry.isPending ? 'Registrando...' : addForm.type === 'INCOME' ? 'Registrar Ingreso' : 'Registrar Egreso'}
          </button>
        </form>
      </Modal>
      </WriteAccess>

      <WriteAccess excludeRoles={['VENDEDOR']}>
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={selectedEntryIsLinked && canCorrectMethod(selectedEntry) ? 'Cambiar método de pago' : 'Editar Movimiento'}>
        <form onSubmit={handleEdit} className="space-y-4">
          <EntryContext entry={selectedEntry} />
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Nuevo monto (S/)</label>
            <input type="number" disabled={selectedEntryIsLinked} min="0.01" step="0.01" value={editForm.amount || ''} onChange={e => setEditForm({ ...editForm, amount: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" required /></div>
          {selectedEntryIsLinked ? <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm" aria-label="Comprobante de origen">
            <p className="font-semibold text-gray-800">{selectedEntry?.voucherType === 'BOLETA' ? 'Boleta' : selectedEntry?.voucherType === 'FACTURA' ? 'Factura' : 'Nota de venta'}{[selectedEntry?.voucherSeries, selectedEntry?.voucherNumber].filter(Boolean).length > 0 ? ` · ${[selectedEntry?.voucherSeries, selectedEntry?.voucherNumber].filter(Boolean).join('-')}` : ''}</p>
            <p className="mt-1 text-gray-600">El comprobante, su serie y su número se conservan. Cualquier corrección debe realizarse desde la operación original.</p>
          </div> : <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Comprobante</label>
            <div className="flex gap-2">
              {[{ value: 'NONE', label: 'Ninguno' }, { value: 'BOLETA', label: 'Boleta' }, { value: 'FACTURA', label: 'Factura' }].map(opt => (
                <button key={opt.value} type="button" onClick={() => setEditForm({ ...editForm, voucherType: opt.value, voucherSeries: '', voucherNumber: '' })}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${editForm.voucherType === opt.value
                    ? opt.value === 'BOLETA' ? 'bg-primary-600 text-white border-primary-600' : opt.value === 'FACTURA' ? 'bg-blue-600 text-white border-blue-600' : 'bg-gray-600 text-white border-gray-600'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {(editForm.voucherType === 'BOLETA' || editForm.voucherType === 'FACTURA') && (
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Serie</label>
                <input value={editForm.voucherSeries} onChange={e => setEditForm({ ...editForm, voucherSeries: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="B001" maxLength={4} /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Correlativo</label>
                <input value={editForm.voucherNumber} onChange={e => setEditForm({ ...editForm, voucherNumber: e.target.value.replace(/\D/g, '').slice(0, 8) })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="00000001" /></div>
            </div>
          )}
          </>}
          <div><label className="mb-1 block text-sm font-medium text-gray-700">Método de pago</label>
            {selectedEntryIsLinked && selectedEntry && entryPaymentMethod(selectedEntry) && !canCorrectMethod(selectedEntry) ? <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">{entryPaymentMethod(selectedEntry)} · Vinculado a la operación original</p> : <SelectField aria-label="Método de pago del movimiento" value={editForm.paymentMethodId} onChange={e => setEditForm({ ...editForm, paymentMethodId: e.target.value })} className="w-full rounded-lg border border-gray-200 p-2 text-sm"><option value="">{selectedEntry ? entryPaymentMethod(selectedEntry) || 'Seleccionar método' : 'Seleccionar método'}</option>{paymentMethods.filter(pm => pm.isActive).map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}</SelectField>}
            {selectedEntryIsLinked && <p className="mt-1 text-xs text-gray-500">{canCorrectMethod(selectedEntry) ? 'El cambio de método también se aplica a la venta o abono original. El importe y el comprobante ya emitido se conservan.' : 'El importe se conserva porque pertenece a la operación original.'}</p>}
          </div>
          {isManualExpenseEdit && <ExpenseFundingFields value={editForm.funding} amount={editForm.amount} onChange={funding => setEditForm(prev => ({ ...prev, funding }))} availableCash={cashMethodKey(editMethod) === 'efectivo' ? availableEditCash : undefined} optional={selectedEntry?.amountFromRegister == null} nonCashMethod={!!editMethod && cashMethodKey(editMethod) !== 'efectivo'} />}
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Razón del cambio <span className="text-red-500">*</span></label>
            <textarea minLength={5} value={editForm.reason} onChange={e => setEditForm({ ...editForm, reason: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" rows={2} required /></div>
          <button type="submit" disabled={editEntry.isPending || invalidEditExpense} className="w-full py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 font-semibold transition-colors">
            {editEntry.isPending ? 'Guardando...' : 'Guardar cambio'}
          </button>
        </form>
      </Modal>

      <Modal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Anular Movimiento">
        <form onSubmit={handleDelete} className="space-y-4">
          <EntryContext entry={selectedEntry} />
          <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-sm text-red-700">
            Esta acción marcará el movimiento como anulado. No se puede deshacer.
          </div>
          <div><label htmlFor="cash-delete-reason" className="block text-sm font-medium text-gray-700 mb-1">Razón de anulación <span className="text-red-500">*</span></label>
            <textarea id="cash-delete-reason" value={deleteReason} onChange={e => setDeleteReason(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" rows={2} required minLength={5} />
            <p className="mt-1 text-xs text-gray-500">Mínimo 5 caracteres.</p></div>
          <button type="submit" disabled={deleteEntryMutation.isPending || !validDeleteReason} className="w-full py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 font-semibold transition-colors">
            {deleteEntryMutation.isPending ? 'Anulando...' : 'Confirmar anulación'}
          </button>
        </form>
      </Modal>

      <Modal isOpen={showAdjustModal} onClose={() => setShowAdjustModal(false)} title="Ajuste de Caja">
        <form onSubmit={async (e) => { e.preventDefault(); if (!validAdjust) return; try { await adjustOpening.mutateAsync({ registerId: register.id, data: { openingBalance: adjustAmount, reason: adjustForm.reason.trim() } }); setShowAdjustModal(false); } catch { /* el aviso ya se mostró */ } }} className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800 flex items-start gap-2">
            <SlidersHorizontal size={15} className="mt-0.5 flex-shrink-0" />
            <span>Ajusta el saldo de apertura. Útil cuando la caja se abrió automáticamente por una venta sin saldo inicial.</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-center">
              <div className="text-[11px] text-gray-400 mb-1 uppercase tracking-wide font-semibold">Apertura actual</div>
              <div className="text-lg font-bold text-gray-700">S/ {(register?.openingBalance || 0).toFixed(2)}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
              <div className="text-[11px] text-amber-600 mb-1 uppercase tracking-wide font-semibold">Efectivo esperado</div>
              <div className="text-lg font-bold text-amber-700">{money(summary.expectedCash)}</div>
            </div>
          </div>
          <div><label htmlFor="cash-adjust-opening" className="block text-sm font-medium text-gray-700 mb-1">Nuevo saldo de apertura (S/)</label>
            <input id="cash-adjust-opening" type="number" inputMode="decimal" min="0" step="0.01" value={adjustForm.openingBalance} onChange={e => setAdjustForm({ ...adjustForm, openingBalance: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-lg text-center font-bold" placeholder="0.00" required />
            <p className="mt-1 text-xs text-gray-500">Puedes dejarlo en 0.00 si la caja empezó sin efectivo.</p></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Motivo del ajuste <span className="text-red-500">*</span></label>
            <textarea value={adjustForm.reason} onChange={e => setAdjustForm({ ...adjustForm, reason: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" rows={2} placeholder="Ej: Caja abierta por venta, saldo inicial era S/ 150.00" required minLength={5} /></div>
          <button type="submit" disabled={adjustOpening.isPending || adjustForm.reason.trim().length < 5 || !validAdjust || adjustAmount === (register?.openingBalance || 0)}
            className="w-full py-2.5 bg-amber-500 text-white rounded-xl hover:bg-amber-600 disabled:opacity-50 font-semibold transition-colors">
            {adjustOpening.isPending ? 'Ajustando...' : 'Confirmar ajuste'}
          </button>
        </form>
      </Modal>

      </WriteAccess>

      <WriteAccess><Modal isOpen={showCloseModal} onClose={() => setShowCloseModal(false)} title="Cerrar caja con arqueo">
        {closeTarget && <CashCloseForm register={closeTarget} pending={closeRegister.isPending} onSubmit={async data => { await closeRegister.mutateAsync({ registerId: closeTarget.id, data }); setShowCloseModal(false); }} />}
      </Modal></WriteAccess>
    </div>
  );
}

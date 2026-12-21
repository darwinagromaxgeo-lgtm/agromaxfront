import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Plus, Search, X } from 'lucide-react';
import type { PurchaseOrder, PurchaseOrderStatus } from '../../../shared/types';
import { DataTable } from '../../../shared/components/DataTable';
import { Pagination } from '../../../shared/components/Pagination';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { WriteAccess } from '../../../shared/components/WriteAccess';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import { useApprovePurchaseOrder, usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { usePurchaseOrderPdf } from '../hooks/usePurchaseOrderPdf';
import { PurchaseOrderActions, type PurchaseOrderActionHandlers } from '../components/PurchaseOrderActions';
import { PurchaseOrderStatusBadge } from '../components/PurchaseOrderStatusBadge';
import { PurchaseOrderDetailModal } from '../components/PurchaseOrderDetailModal';
import { CancelPurchaseOrderModal } from '../components/CancelPurchaseOrderModal';
import { formatMoney, formatOrderDate } from '../utils/purchaseOrderLabels';

const PAGE_SIZE = 20;
const STATUS_FILTERS: { value: '' | PurchaseOrderStatus; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'APPROVED', label: 'Aprobadas' },
  { value: 'CONVERTED', label: 'Convertidas' },
  { value: 'CANCELLED', label: 'Anuladas' },
];

export function PurchaseOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewId = searchParams.get('view');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim());
  const [status, setStatus] = useState<'' | PurchaseOrderStatus>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [approveTarget, setApproveTarget] = useState<PurchaseOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);

  const { data, isLoading, isError } = usePurchaseOrders({
    page, limit: PAGE_SIZE, status: status || undefined, search: debouncedSearch || undefined,
    startDate: startDate || undefined, endDate: endDate || undefined,
  });
  const approve = useApprovePurchaseOrder();
  const pdf = usePurchaseOrderPdf();
  const orders: PurchaseOrder[] = data?.data || [];
  const total = data?.total || 0;
  const hasFilters = !!(search || status || startDate || endDate);

  const openDetail = (order: PurchaseOrder) => setSearchParams(params => { params.set('view', order.id); return params; });
  const closeDetail = () => setSearchParams(params => { params.delete('view'); return params; }, { replace: true });
  const handlers: PurchaseOrderActionHandlers = {
    onView: openDetail, onPdf: pdf.download, onApprove: setApproveTarget, onCancel: setCancelTarget, pdfBusyId: pdf.busyId,
  };
  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => { setter(value); setPage(1); };
  const clearFilters = () => { setSearch(''); setStatus(''); setStartDate(''); setEndDate(''); setPage(1); };

  const confirmApprove = async () => {
    if (!approveTarget) return;
    try { await approve.mutateAsync(approveTarget.id); setApproveTarget(null); } catch { /* toast shown by the hook */ }
  };

  const columns = [
    { key: 'orderNumber', header: 'N°', render: (o: PurchaseOrder) => <span className="font-mono font-semibold text-primary-700">{o.orderNumber}</span> },
    { key: 'issueDate', header: 'Fecha', render: (o: PurchaseOrder) => formatOrderDate(o.issueDate) },
    { key: 'supplier', header: 'Proveedor', wrap: true, render: (o: PurchaseOrder) => (
      <div className="max-w-[18rem]"><span className="font-medium text-gray-800">{o.supplier}</span>{o.supplierRuc && <span className="block text-xs text-gray-500">RUC {o.supplierRuc}</span>}</div>
    ) },
    { key: 'items', header: 'Ítems', render: (o: PurchaseOrder) => o.items.length },
    { key: 'total', header: 'Total', className: 'text-right tabular-nums font-semibold', headerClassName: 'text-right', render: (o: PurchaseOrder) => formatMoney(o.total, o.currency) },
    { key: 'status', header: 'Estado', render: (o: PurchaseOrder) => <PurchaseOrderStatusBadge status={o.status} /> },
    { key: 'actions', header: 'Acciones', render: (o: PurchaseOrder) => <PurchaseOrderActions order={o} layout="icons" handlers={handlers} /> },
  ];

  const mobileCard = (o: PurchaseOrder) => (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <button type="button" onClick={() => openDetail(o)} className="block w-full text-left" aria-label={`Ver detalle de ${o.orderNumber}`}>
        <span className="mb-1 flex items-start justify-between gap-2">
          <span className="font-mono font-semibold text-primary-700">{o.orderNumber}</span>
          <PurchaseOrderStatusBadge status={o.status} />
        </span>
        <span className="block font-medium leading-snug text-gray-800">{o.supplier}</span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
          {o.supplierRuc && <span>RUC {o.supplierRuc}</span>}
          <span>{formatOrderDate(o.issueDate)}</span>
          <span>{o.items.length} ítem{o.items.length === 1 ? '' : 's'}</span>
        </span>
        <span className="mt-2 block text-lg font-bold tabular-nums text-gray-900">{formatMoney(o.total, o.currency)}</span>
      </button>
      <div className="mt-3 border-t border-gray-100 pt-3">
        <PurchaseOrderActions order={o} layout="buttons" handlers={{ ...handlers, onView: undefined }} />
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Órdenes de compra"
        icon={ClipboardCheck}
        subtitle="Pedidos a proveedores. No mueven stock ni caja hasta convertirlos en compra."
        actions={<WriteAccess><Link to="/purchase-orders/new" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-primary-700"><Plus size={16} aria-hidden="true" /> Nueva orden</Link></WriteAccess>}
      />

      <div className="mb-4 space-y-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Buscar órdenes de compra" placeholder="Buscar por N°, proveedor o RUC..." value={search}
            onChange={(e) => resetPage(setSearch)(e.target.value)}
            className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div role="group" aria-label="Filtrar por estado" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:pb-0">
            {STATUS_FILTERS.map(option => (
              <button key={option.value || 'all'} type="button" aria-pressed={status === option.value} onClick={() => resetPage(setStatus)(option.value)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${status === option.value ? 'border-primary-300 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                {option.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
            <div>
              <label htmlFor="po-start-date" className="mb-1 block text-xs font-medium text-gray-500">Desde</label>
              <input id="po-start-date" type="date" value={startDate} max={endDate || undefined} onChange={(e) => resetPage(setStartDate)(e.target.value)} className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div>
              <label htmlFor="po-end-date" className="mb-1 block text-xs font-medium text-gray-500">Hasta</label>
              <input id="po-end-date" type="date" value={endDate} min={startDate || undefined} onChange={(e) => resetPage(setEndDate)(e.target.value)} className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 sm:col-span-1">
                <X size={14} aria-hidden="true" /> Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {isError && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">No se pudieron cargar las órdenes de compra.</div>}
      <DataTable
        columns={columns}
        data={orders}
        isLoading={isLoading}
        onRowClick={openDetail}
        mobileCard={mobileCard}
        emptyState={(
          <div className="text-sm text-gray-400">
            <ClipboardCheck size={32} className="mx-auto mb-2 text-gray-200" aria-hidden="true" />
            {hasFilters ? 'Ninguna orden coincide con los filtros.' : 'Todavía no hay órdenes de compra.'}
          </div>
        )}
      />
      <Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} onPageChange={setPage} />

      <PurchaseOrderDetailModal orderId={viewId} onClose={closeDetail} handlers={handlers} />
      <CancelPurchaseOrderModal order={cancelTarget} onClose={() => setCancelTarget(null)} />
      <ConfirmDialog
        isOpen={!!approveTarget}
        title={`Aprobar ${approveTarget?.orderNumber || 'orden de compra'}`}
        message={<>La orden de <span className="font-semibold text-gray-800">{approveTarget?.supplier}</span> por <span className="font-semibold text-gray-800">{approveTarget ? formatMoney(approveTarget.total, approveTarget.currency) : ''}</span> quedará aprobada y lista para convertirse en compra.</>}
        confirmLabel="Aprobar"
        tone="primary"
        loading={approve.isPending}
        loadingLabel="Aprobando..."
        onConfirm={confirmApprove}
        onCancel={() => setApproveTarget(null)}
      />
    </div>
  );
}

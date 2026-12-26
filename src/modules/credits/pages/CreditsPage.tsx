import { SelectField } from '../../../shared/components/SelectField';
import { WriteAccess } from '../../../shared/components/WriteAccess';
import React, { useMemo, useState } from 'react';
import { useCredits, useDeleteCredit, useCreditById } from '../hooks/useCredits';
import { useClients } from '../../clients/hooks/useClients';
import { Modal } from '../../../shared/components/Modal';
import { Pagination } from '../../../shared/components/Pagination';
import { BatchPaymentModal } from '../components/BatchPaymentModal';
import { EditCreditItemsModal } from '../components/EditCreditItemsModal';
import { ExportClientStatementButton } from '../components/ExportClientStatementButton';
import { downloadCreditsDetailedPdf } from '../utils/creditsPdf';
import { creditService } from '../services/creditService';
import { CreditCard, DollarSign, Edit2, Ban, ChevronDown, ChevronRight, Search, User, Eye, ShoppingBag, FileDown, Loader2, History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import type { CreditAccount, Client } from '../../../shared/types';
import { useAuth } from '../../../app/providers/AuthProvider';

type Status = CreditAccount['status'];
const STATUS_RANK: Record<Status, number> = { PENDING: 3, PARTIAL: 2, PAID: 1, CANCELLED: 0 };

interface ClientGroup {
  clientId: string;
  clientName: string;
  credits: CreditAccount[];
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  worstStatus: Status;
}

const statusLabels: Record<Status, { label: string; class: string }> = {
  PENDING: { label: 'Pendiente', class: 'bg-yellow-100 text-yellow-800' },
  PARTIAL: { label: 'Parcial', class: 'bg-blue-100 text-blue-800' },
  PAID: { label: 'Pagado', class: 'bg-primary-100 text-primary-800' },
  CANCELLED: { label: 'Anulado', class: 'bg-gray-100 text-gray-600' },
};

const PAGE_SIZE = 10;

export function CreditsPage() {
  const { selectedBranch } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | Status>('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [batchClient, setBatchClient] = useState<{ id: string; name: string; credits: CreditAccount[] } | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedCredit, setSelectedCredit] = useState<CreditAccount | null>(null);
  const [pdfLoadingId, setPdfLoadingId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteTouched, setDeleteTouched] = useState(false);

  const {
    data: detailCredit,
    isLoading: detailLoading,
  } = useCreditById(showDetailModal && selectedCredit ? selectedCredit.id : '');

  const fullCredit: CreditAccount | null = detailCredit || selectedCredit;

  const { data, isLoading } = useCredits({ limit: 1000, status: statusFilter || undefined });
  const { data: clientsData } = useClients({ limit: 500 });
  const deleteCreditMutation = useDeleteCredit();

  const credits: CreditAccount[] = data?.data || [];
  const clients: Client[] = clientsData?.data || [];

  const clientMap = useMemo(() => new Map<string, Client>(clients.map((c: Client) => [c.id, c])), [clients]);
  const getClientName = (id: string) => clientMap.get(id)?.name || 'N/A';

  const groups: ClientGroup[] = useMemo(() => {
    const byClient = new Map<string, CreditAccount[]>();
    for (const credit of credits) {
      const arr = byClient.get(credit.clientId) || [];
      arr.push(credit);
      byClient.set(credit.clientId, arr);
    }

    const result: ClientGroup[] = [];
    for (const [clientId, clientCredits] of byClient.entries()) {
      const activeCredits = clientCredits.filter(c => c.status !== 'CANCELLED');
      const totalAmount = activeCredits.reduce((s, c) => s + c.totalAmount, 0);
      const paidAmount = activeCredits.reduce((s, c) => s + c.paidAmount, 0);
      const pendingAmount = activeCredits.reduce((s, c) => s + c.pendingAmount, 0);
      const worstStatus = clientCredits.reduce<Status>(
        (worst, c) => (STATUS_RANK[c.status as Status] > STATUS_RANK[worst] ? (c.status as Status) : worst),
        'CANCELLED',
      );
      result.push({
        clientId,
        clientName: clientMap.get(clientId)?.name || 'N/A',
        credits: clientCredits.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
        totalAmount,
        paidAmount,
        pendingAmount,
        worstStatus,
      });
    }

    const searchLower = search.trim().toLowerCase();
    const filtered = searchLower
      ? result.filter((g) => g.clientName.toLowerCase().includes(searchLower))
      : result;

    return filtered.sort((a, b) => b.pendingAmount - a.pendingAmount);
  }, [credits, clientMap, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedGroups = groups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleExpanded = (clientId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  };

  const openBatchForGroup = (group: ClientGroup) => {
    const openCredits = group.credits.filter((c) => ['PENDING', 'PARTIAL'].includes(c.status));
    if (openCredits.length === 0) return;
    setBatchClient({ id: group.clientId, name: group.clientName, credits: openCredits });
  };

  const openDetail = (credit: CreditAccount) => {
    setSelectedCredit(credit);
    setShowDetailModal(true);
  };
  const openEdit = (credit: CreditAccount) => {
    setSelectedCredit(credit);
    setShowEditModal(true);
  };
  const openDelete = (credit: CreditAccount) => {
    setSelectedCredit(credit);
    setDeleteReason('');
    setDeleteTouched(false);
    setShowDeleteModal(true);
  };

  const deleteReasonError = deleteReason.trim().length < 5 ? 'Escribe el motivo (mínimo 5 caracteres).' : '';
  const handleDelete = async () => {
    setDeleteTouched(true);
    if (!selectedCredit || deleteReasonError) return;
    try {
      await deleteCreditMutation.mutateAsync({ creditId: selectedCredit.id, reason: deleteReason.trim() });
      setShowDeleteModal(false);
    } catch { /* el hook ya muestra el error */ }
  };

  const receivable = useMemo(() => {
    const open = credits.filter(c => c.status === 'PENDING' || c.status === 'PARTIAL');
    return { amount: open.reduce((sum, c) => sum + c.pendingAmount, 0), clients: new Set(open.map(c => c.clientId)).size };
  }, [credits]);

  const handleDownloadCreditPdf = async (credit: CreditAccount) => {
    setPdfLoadingId(credit.id);
    try {
      const full = await creditService.getById(credit.id);
      const client = clientMap.get(credit.clientId);
      downloadCreditsDetailedPdf({
        credits: [full],
        clients: client ? [client] : clients,
      });
    } catch {
      toast.error('Error al generar el PDF');
    } finally {
      setPdfLoadingId(null);
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <CreditCard size={24} /> Créditos
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Cuentas por cobrar de <span className="font-medium text-gray-700">{selectedBranch?.name || 'la sucursal activa'}</span>
          </p>
        </div>
        {!isLoading && statusFilter !== 'PAID' && statusFilter !== 'CANCELLED' && (
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 sm:text-right">
            <div className="text-xs font-medium text-red-700">Total por cobrar</div>
            <div className="text-xl font-bold text-red-700">S/ {receivable.amount.toFixed(2)}</div>
            <div className="text-xs text-red-600">{receivable.clients} {receivable.clients === 1 ? 'cliente' : 'clientes'} con saldo pendiente</div>
          </div>
        )}
      </div>

      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar cliente..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>
        <SelectField
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as any);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm"
        >
          <option value="">Todos los estados</option>
          <option value="PENDING">Pendiente</option>
          <option value="PARTIAL">Parcial</option>
          <option value="PAID">Pagado</option>
          <option value="CANCELLED">Anulado</option>
        </SelectField>
        <div className="text-sm text-gray-500 ml-auto">
          {groups.length} {groups.length === 1 ? 'cliente' : 'clientes'}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Cargando...</div>
        ) : pagedGroups.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <User size={40} className="mx-auto mb-2 opacity-50" />
            <div>No hay créditos que coincidan</div>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {pagedGroups.map((group) => {
              const isOpen = expanded.has(group.clientId);
              const st = statusLabels[group.worstStatus];
              return (
                <div key={group.clientId}>
                  {/* Accordion header */}
                  <div
                    role="button" tabIndex={0}
                    onClick={() => toggleExpanded(group.clientId)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleExpanded(group.clientId); } }}
                    className="w-full px-4 py-3.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 hover:bg-gray-50 transition-colors text-left cursor-pointer"
                  >
                    <div className="text-gray-400 flex-shrink-0">
                      {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </div>
                    <div className="w-9 h-9 rounded-full bg-primary-50 text-primary-700 flex items-center justify-center font-semibold text-sm shrink-0">
                      {group.clientName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-800 break-words sm:truncate">{group.clientName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${st.class}`}>{st.label}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-500 flex-wrap">
                        <span>{group.credits.length} {group.credits.length === 1 ? 'cuenta' : 'cuentas'}</span>
                        <span className="font-bold text-red-600">S/ {group.pendingAmount.toFixed(2)}</span>
                        <span className="hidden sm:inline text-gray-300">·</span>
                        <span className="hidden sm:inline">Total: S/ {group.totalAmount.toFixed(2)}</span>
                      </div>
                    </div>
                    {/* Actions — stop propagation */}
                    <div className="flex w-full sm:w-auto items-center justify-end gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      {group.pendingAmount > 0 && (
                        <WriteAccess excludeRoles={['VENDEDOR']}><button
                          onClick={() => openBatchForGroup(group)}
                          className="flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg hover:bg-primary-700 transition-colors"
                        >
                          <DollarSign size={13} /> Registrar abono
                        </button></WriteAccess>
                      )}
                      <button
                        onClick={() => navigate(`/credits/client/${group.clientId}`)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 sm:p-0 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 sm:hover:bg-transparent"
                        title="Ver histórico del cliente"
                        aria-label={`Ver histórico de ${group.clientName}`}
                      >
                        <History size={16} className="sm:hidden" /> <span className="hidden sm:inline">Histórico</span>
                      </button>
                      {(() => {
                        const c = clientMap.get(group.clientId);
                        return c ? <ExportClientStatementButton client={c} variant="icon" /> : null;
                      })()}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="bg-gray-50/60 px-4 pb-4 pt-2">

                      {/* ── Mobile cards ── */}
                      <div className="lg:hidden space-y-2">
                        {group.credits.map((c) => {
                          const cst = statusLabels[c.status as Status];
                          return (
                            <div key={c.id} className="bg-white rounded-lg border border-gray-200 p-3">
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div>
                                  {c.name
                                    ? <span className="font-medium text-gray-800 text-sm">{c.name}</span>
                                    : <span className="text-gray-400 italic text-sm">Sin nombre</span>}
                                  <div className="text-xs text-gray-400 mt-0.5">{new Date(c.createdAt).toLocaleDateString('es-PE')}</div>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${cst.class}`}>{cst.label}</span>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 text-xs mb-3">
                                <div className="bg-gray-50 rounded px-2 py-1.5 text-center">
                                  <div className="text-gray-400">Total</div>
                                  <div className="font-semibold text-gray-700">S/ {c.totalAmount.toFixed(2)}</div>
                                </div>
                                <div className="bg-primary-50 rounded px-2 py-1.5 text-center">
                                  <div className="text-primary-600">Pagado</div>
                                  <div className="font-semibold text-primary-700">S/ {c.paidAmount.toFixed(2)}</div>
                                </div>
                                <div className="bg-red-50 rounded px-2 py-1.5 text-center">
                                  <div className="text-red-500">Pendiente</div>
                                  <div className="font-semibold text-red-600">S/ {c.pendingAmount.toFixed(2)}</div>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button title="Ver detalle" onClick={() => openDetail(c)} className="flex-1 flex items-center justify-center gap-1 py-2 text-xs bg-primary-50 text-primary-700 hover:bg-primary-100 rounded-md font-medium transition-colors">
                                  <Eye size={12} /> Ver
                                </button>
                                <button title="Descargar PDF detallado" onClick={() => handleDownloadCreditPdf(c)} disabled={pdfLoadingId === c.id} aria-label="Descargar PDF detallado" className="px-3 py-2 text-gray-500 hover:text-primary-600 bg-gray-50 hover:bg-gray-100 rounded-md disabled:opacity-50 transition-colors">
                                  {pdfLoadingId === c.id ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
                                </button>
                                <WriteAccess excludeRoles={['VENDEDOR']}><button title="Editar crédito" aria-label="Editar crédito" disabled={c.status === 'CANCELLED'} onClick={() => openEdit(c)} className="px-3 py-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-40">
                                  <Edit2 size={14} />
                                </button></WriteAccess>
                                <WriteAccess excludeRoles={['VENDEDOR']}><button title="Anular crédito y sus ventas" aria-label="Anular crédito y sus ventas" disabled={c.status === 'CANCELLED'} onClick={() => openDelete(c)} className="px-3 py-2 text-red-600 bg-red-50 hover:bg-red-100 rounded-md transition-colors disabled:opacity-40">
                                  <Ban size={14} />
                                </button></WriteAccess>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* ── Desktop table ── */}
                      <div className="hidden lg:block overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-xs text-gray-500 text-left">
                              <th className="py-2 pr-3 font-medium">Cuenta</th>
                              <th className="py-2 pr-3 font-medium">Fecha</th>
                              <th className="py-2 pr-3 font-medium">Total</th>
                              <th className="py-2 pr-3 font-medium">Pagado</th>
                              <th className="py-2 pr-3 font-medium">Pendiente</th>
                              <th className="py-2 pr-3 font-medium">Estado</th>
                              <th className="py-2 pr-3 font-medium">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {group.credits.map((c) => {
                              const cst = statusLabels[c.status as Status];
                              return (
                                <tr key={c.id} className="hover:bg-white">
                                  <td className="py-2 pr-3">{c.name ? <span className="font-medium text-gray-800">{c.name}</span> : <span className="text-gray-400 italic">—</span>}</td>
                                  <td className="py-2 pr-3 text-gray-600">{new Date(c.createdAt).toLocaleDateString('es-PE')}</td>
                                  <td className="py-2 pr-3 text-gray-700">S/ {c.totalAmount.toFixed(2)}</td>
                                  <td className="py-2 pr-3 text-primary-600">S/ {c.paidAmount.toFixed(2)}</td>
                                  <td className="py-2 pr-3 text-red-600 font-medium">S/ {c.pendingAmount.toFixed(2)}</td>
                                  <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cst.class}`}>{cst.label}</span></td>
                                  <td className="py-2 pr-3">
                                    <div className="flex items-center gap-2">
                                      <button title="Ver detalle" onClick={() => openDetail(c)} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-primary-50 text-primary-700 hover:bg-primary-100 rounded-md font-medium"><Eye size={12} /> Ver</button>
                                      <button title="Descargar PDF detallado" onClick={() => handleDownloadCreditPdf(c)} disabled={pdfLoadingId === c.id} className="text-gray-500 hover:text-primary-600 disabled:opacity-50">
                                        {pdfLoadingId === c.id ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
                                      </button>
                                      <WriteAccess excludeRoles={['VENDEDOR']}><button title="Editar crédito" disabled={c.status === 'CANCELLED'} onClick={() => openEdit(c)} className="text-blue-600 hover:text-blue-800"><Edit2 size={13} /></button></WriteAccess>
                                      <WriteAccess excludeRoles={['VENDEDOR']}><button title="Anular crédito y sus ventas" aria-label="Anular crédito y sus ventas" disabled={c.status === 'CANCELLED'} onClick={() => openDelete(c)} className="text-red-600 hover:text-red-800 disabled:opacity-40"><Ban size={13} /></button></WriteAccess>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />

      {batchClient && (
        <BatchPaymentModal
          isOpen={!!batchClient}
          onClose={() => setBatchClient(null)}
          clientId={batchClient.id}
          clientName={batchClient.name}
          openCredits={batchClient.credits}
        />
      )}

      {/* Modal: Ver detalle de cuenta (productos + pagos) */}
      <Modal isOpen={showDetailModal} onClose={() => setShowDetailModal(false)} title="Detalle de la cuenta" size="xl">
        {/* Spinner mientras llegan los datos del endpoint /credits/:id */}
        {detailLoading && !detailCredit ? (
          <div className="flex items-center justify-center py-10 gap-2 text-gray-500">
            <Loader2 size={22} className="animate-spin text-primary-600" />
            <span className="text-sm">Cargando productos...</span>
          </div>
        ) : fullCredit && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-xs text-gray-500">Cuenta</div>
                <div className="text-sm font-medium text-gray-800">
                  {fullCredit.name || <span className="italic text-gray-400">Sin nombre</span>}
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-xs text-gray-500">Fecha</div>
                <div className="text-sm font-medium text-gray-800">
                  {new Date(fullCredit.createdAt).toLocaleDateString('es-PE')}
                </div>
              </div>
              <div className="bg-primary-50 rounded-lg p-3">
                <div className="text-xs text-primary-700">Pagado</div>
                <div className="text-sm font-bold text-primary-700">S/ {fullCredit.paidAmount.toFixed(2)}</div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-xs text-red-600">Pendiente</div>
                <div className="text-sm font-bold text-red-600">S/ {fullCredit.pendingAmount.toFixed(2)}</div>
              </div>
            </div>

            {fullCredit.saleDetails && fullCredit.saleDetails.length > 0 ? (
              <div className="space-y-3 max-h-96 overflow-y-auto scrollbar-thin pr-1">
                {fullCredit.saleDetails.map((sale, sIdx) => (
                  <div key={sIdx} className="bg-gray-50 rounded-lg p-3">
                    <div className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1">
                      <ShoppingBag size={12} /> Venta {sIdx + 1} — {new Date(sale.date).toLocaleDateString('es-PE')} · S/ {sale.total.toFixed(2)}
                    </div>
                    <div className="border border-gray-200 rounded overflow-x-auto bg-white">
                      <table className="min-w-full divide-y divide-gray-200 text-sm">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="px-3 py-1.5 text-left text-xs font-medium text-gray-500">Producto</th>
                            <th className="hidden sm:table-cell px-3 py-1.5 text-left text-xs font-medium text-gray-500">Empresa</th>
                            <th className="px-3 py-1.5 text-right text-xs font-medium text-gray-500">Cant.</th>
                            <th className="px-3 py-1.5 text-right text-xs font-medium text-gray-500">P. Unit.</th>
                            <th className="px-3 py-1.5 text-right text-xs font-medium text-gray-500">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {sale.items.map((item: any, idx: number) => (
                            <tr key={idx}>
                              <td className="px-3 py-1.5 font-medium">{item.productName}</td>
                              <td className="hidden sm:table-cell px-3 py-1.5 text-gray-600">{item.companyName}</td>
                              <td className="px-3 py-1.5 text-right">{item.quantity}</td>
                              <td className="px-3 py-1.5 text-right whitespace-nowrap">S/ {item.unitPrice.toFixed(2)}</td>
                              <td className="px-3 py-1.5 text-right font-medium whitespace-nowrap">S/ {item.subtotal.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-sm text-gray-400">
                No hay ventas vinculadas a esta cuenta.
              </div>
            )}

            {fullCredit.payments && fullCredit.payments.length > 0 && (
              <div className="border-t pt-3">
                <div className="text-xs font-semibold text-gray-500 mb-2">Historial de abonos</div>
                <div className="space-y-1.5">
                  {fullCredit.payments.map((p, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-primary-50/60 rounded px-3 py-1.5 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="text-gray-500">{new Date(p.paymentDate).toLocaleDateString('es-PE')}</span>
                        <span className="font-medium text-primary-700">S/ {p.amount.toFixed(2)}</span>
                        {p.paymentMethodName && (
                          <span className="text-xs bg-white border rounded px-1.5 py-0.5 text-gray-600">{p.paymentMethodName}</span>
                        )}
                      </div>
                      {p.receivedByName && <span className="text-xs text-gray-400">por {p.receivedByName}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <EditCreditItemsModal
        credit={showEditModal ? selectedCredit : null}
        onClose={() => setShowEditModal(false)}
      />

      <Modal isOpen={showDeleteModal} onClose={() => { if (!deleteCreditMutation.isPending) setShowDeleteModal(false); }} title="Anular crédito y sus ventas">
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-sm text-red-900">
            <p className="font-semibold">Esto anula toda la cuenta, no solo el saldo:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>{selectedCredit?.saleIds?.length === 1 ? 'Se anula la venta vinculada' : `Se anulan ${selectedCredit?.saleIds?.length ? `las ${selectedCredit.saleIds.length}` : 'las'} ventas vinculadas`} a este crédito.</li>
              <li>Los productos de esas ventas vuelven al stock.</li>
              {(selectedCredit?.paidAmount ?? 0) > 0 && <li>Los abonos ya cobrados (S/ {selectedCredit?.paidAmount.toFixed(2)}) se retiran de Caja.</li>}
              <li>La cuenta deja de aparecer en Créditos. No se puede deshacer.</li>
            </ul>
            <p className="mt-2 text-xs">Si una venta ya tiene un comprobante enviado a SUNAT, la anulación se bloquea.</p>
          </div>
          <div className="bg-gray-50 p-3 rounded-lg text-sm space-y-0.5">
            <div>Cliente: <span className="font-medium">{selectedCredit ? getClientName(selectedCredit.clientId) : ''}</span></div>
            {selectedCredit?.name && <div>Cuenta: <span className="font-medium">{selectedCredit.name}</span></div>}
            <div>Total: <span className="font-medium">S/ {selectedCredit?.totalAmount.toFixed(2)}</span></div>
            <div>Pagado: <span className="text-primary-600">S/ {selectedCredit?.paidAmount.toFixed(2)}</span></div>
            <div>Pendiente: <span className="text-red-600 font-medium">S/ {selectedCredit?.pendingAmount.toFixed(2)}</span></div>
          </div>
          <label className="block text-sm font-medium text-gray-700">
            Motivo de la anulación <span className="text-red-600">*</span>
            <textarea
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              onBlur={() => setDeleteTouched(true)}
              rows={2}
              maxLength={500}
              placeholder="Ej.: venta registrada al cliente equivocado"
              aria-invalid={deleteTouched && !!deleteReasonError}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-red-400"
            />
            <span className="mt-1 block text-xs font-normal text-gray-500">Quedará registrado en las ventas anuladas y en Caja.</span>
            {deleteTouched && deleteReasonError && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{deleteReasonError}</span>}
          </label>
          <div className="flex gap-3">
            <button onClick={() => setShowDeleteModal(false)} disabled={deleteCreditMutation.isPending} className="flex-1 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancelar</button>
            <button onClick={handleDelete} disabled={deleteCreditMutation.isPending || (deleteTouched && !!deleteReasonError)} className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed">{deleteCreditMutation.isPending ? 'Anulando…' : 'Anular crédito y ventas'}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

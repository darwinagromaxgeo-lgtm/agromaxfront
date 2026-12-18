import { WriteAccess } from '../../../shared/components/WriteAccess';
import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useClientCredits, useOpenClientCredits } from '../hooks/useCredits';
import { useQuery } from '@tanstack/react-query';
import { useClient } from '../../clients/hooks/useClients';
import { clientService } from '../../clients/services/clientService';
import { Pagination } from '../../../shared/components/Pagination';
import { BatchPaymentModal } from '../components/BatchPaymentModal';
import { ArrowLeft, DollarSign, ShoppingBag, Layers } from 'lucide-react';
import type { Client, CreditAccount, CreditPayment } from '../../../shared/types';

interface TransactionGroup {
  groupId: string;
  paymentDate: string;
  paymentMethodName?: string;
  notes?: string;
  receivedByName?: string;
  total: number;
  breakdown: Array<{ creditId: string; creditName: string; amount: number }>;
}

export function ClientCreditDetailPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [showBatch, setShowBatch] = useState(false);

  const { data, isLoading } = useClientCredits(clientId!, { page, limit: 20 });
  // Los totales y el abono usan todas las cuentas del cliente, no solo la página visible.
  const { data: allData } = useClientCredits(clientId!, { page: 1, limit: 1000 });
  const { data: openData } = useOpenClientCredits(clientId || '');
  const { data: clientById, isError: clientByIdFailed } = useClient(clientId);
  // Respaldo mientras el backend no tenga GET /clients/:id: se busca en la lista de clientes.
  const { data: clientList } = useQuery({ queryKey: ['clients', 'credit-detail-fallback'], queryFn: () => clientService.getAll({ limit: 500 }), enabled: clientByIdFailed });
  const client: Client | undefined = clientById || (clientList?.data as Client[] | undefined)?.find(item => item.id === clientId);

  const credits: CreditAccount[] = data?.data || [];
  const total = data?.total || 0;
  const allCredits: CreditAccount[] = allData?.data || credits;
  const activeCredits = allCredits.filter(c => c.status !== 'CANCELLED');

  const totalPending = activeCredits.reduce((sum, c) => sum + c.pendingAmount, 0);
  const totalDebt = activeCredits.reduce((sum, c) => sum + c.totalAmount, 0);
  const totalPaid = activeCredits.reduce((sum, c) => sum + c.paidAmount, 0);
  const openCredits: CreditAccount[] = Array.isArray(openData) ? openData : allCredits.filter((c) => ['PENDING', 'PARTIAL'].includes(c.status));

  const transactionGroups: TransactionGroup[] = useMemo(() => {
    const byGroup = new Map<string, TransactionGroup>();
    for (const credit of credits) {
      for (const payment of credit.payments || []) {
        if (!payment.paymentGroupId) continue;
        const existing = byGroup.get(payment.paymentGroupId);
        const slice = {
          creditId: credit.id,
          creditName: credit.name || 'Sin nombre',
          amount: payment.amount,
        };
        if (existing) {
          existing.total += payment.amount;
          existing.breakdown.push(slice);
        } else {
          byGroup.set(payment.paymentGroupId, {
            groupId: payment.paymentGroupId,
            paymentDate: payment.paymentDate,
            paymentMethodName: payment.paymentMethodName,
            notes: payment.notes,
            receivedByName: payment.receivedByName,
            total: payment.amount,
            breakdown: [slice],
          });
        }
      }
    }
    return Array.from(byGroup.values())
      .filter((g) => g.breakdown.length > 1)
      .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
  }, [credits]);

  const groupSizeById = useMemo(() => {
    const map = new Map<string, number>();
    for (const credit of credits) {
      for (const p of credit.payments || []) {
        if (!p.paymentGroupId) continue;
        map.set(p.paymentGroupId, (map.get(p.paymentGroupId) || 0) + 1);
      }
    }
    return map;
  }, [credits]);

  const statusLabels: Record<string, { label: string; class: string }> = {
    CANCELLED: { label: 'Anulado', class: 'bg-gray-100 text-gray-600' },
    PENDING: { label: 'Pendiente', class: 'bg-yellow-100 text-yellow-800' },
    PARTIAL: { label: 'Parcial', class: 'bg-blue-100 text-blue-800' },
    PAID: { label: 'Pagado', class: 'bg-primary-100 text-primary-800' },
  };

  if (isLoading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" /></div>;

  return (
    <div>
      <div className="flex flex-wrap items-start gap-3 mb-6">
        <button onClick={() => navigate('/credits')} aria-label="Volver a Créditos" className="p-2 -ml-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-gray-500">Créditos del cliente</p>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 break-words">{client?.name || 'Cliente'}</h1>
          {client?.documentNumber && <p className="text-xs text-gray-500">{client.documentNumber.length === 11 ? 'RUC' : 'DNI'} {client.documentNumber}</p>}
        </div>
        <div className="w-full sm:w-auto sm:ml-auto">
          {openCredits.length > 0 && (
            <WriteAccess excludeRoles={['VENDEDOR']}><button
              onClick={() => setShowBatch(true)}
              className="flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium shadow-sm"
            >
              <DollarSign size={16} /> Registrar abono
            </button></WriteAccess>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
        <div className="bg-gray-50 p-3 sm:p-4 rounded-lg"><div className="text-sm text-gray-500">Total en créditos</div><div className="text-base sm:text-lg font-bold">S/ {totalDebt.toFixed(2)}</div></div>
        <div className="bg-primary-50 p-3 sm:p-4 rounded-lg"><div className="text-sm text-primary-600">Total pagado</div><div className="text-base sm:text-lg font-bold text-primary-600">S/ {totalPaid.toFixed(2)}</div></div>
        <div className="bg-red-50 p-3 sm:p-4 rounded-lg"><div className="text-sm text-red-600">Total pendiente</div><div className="text-base sm:text-lg font-bold text-red-600">S/ {totalPending.toFixed(2)}</div></div>
      </div>

      {transactionGroups.length > 0 && (
        <div className="mb-6 bg-white border rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b bg-gray-50 flex items-center gap-2">
            <Layers size={16} className="text-amber-600" />
            <span className="text-sm font-semibold text-gray-700">Transacciones grupales</span>
            <span className="text-xs text-gray-400">({transactionGroups.length})</span>
          </div>
          <div className="divide-y divide-gray-100">
            {transactionGroups.map((g) => (
              <div key={g.groupId} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-gray-500">{new Date(g.paymentDate).toLocaleDateString('es-PE')}</span>
                    {g.paymentMethodName && (
                      <span className="text-xs bg-white border rounded px-2 py-0.5 text-gray-600">{g.paymentMethodName}</span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 rounded px-2 py-0.5 font-medium">
                      <Layers size={10} /> {g.breakdown.length} cuentas
                    </span>
                  </div>
                  <div className="text-lg font-bold text-primary-700">S/ {g.total.toFixed(2)}</div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {g.breakdown.map((b, i) => (
                    <span key={i} className="text-xs bg-gray-100 text-gray-700 rounded-md px-2 py-1">
                      <span className="font-medium">{b.creditName}</span>
                      <span className="text-gray-400 mx-1">·</span>
                      <span className="text-primary-700 font-semibold">S/ {b.amount.toFixed(2)}</span>
                    </span>
                  ))}
                </div>
                {(g.notes || g.receivedByName) && (
                  <div className="mt-1 text-xs text-gray-400 flex items-center gap-3">
                    {g.notes && <span>{g.notes}</span>}
                    {g.receivedByName && <span>por {g.receivedByName}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        {credits.map((credit) => {
          const st = statusLabels[credit.status] || { label: credit.status, class: 'bg-gray-100' };
          return (
            <div key={credit.id} className="bg-white border rounded-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${st.class}`}>{st.label}</span>
                  <span className="text-sm text-gray-500">{new Date(credit.createdAt).toLocaleDateString('es-PE')}</span>
                  {credit.name && <span className="text-sm font-medium text-gray-700 break-words">· {credit.name}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="text-sm">Total: <span className="font-bold">S/ {credit.totalAmount.toFixed(2)}</span></span>
                  <span className="text-sm text-red-600">Pendiente: <span className="font-bold">S/ {credit.pendingAmount.toFixed(2)}</span></span>
                </div>
              </div>

              {credit.saleDetails && credit.saleDetails.length > 0 && (
                <div className="mb-3 space-y-2">
                  {credit.saleDetails.map((sale, sIdx) => (
                    <div key={sIdx} className="bg-gray-50 rounded-lg p-3">
                      <div className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1">
                        <ShoppingBag size={12} /> Venta {sIdx + 1} — {new Date(sale.date).toLocaleDateString('es-PE')} · S/ {sale.total.toFixed(2)}
                      </div>
                      <div className="border rounded overflow-x-auto bg-white">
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
              )}

              {credit.payments.length > 0 && (
                <div className="border-t pt-2">
                  <div className="text-xs font-medium text-gray-500 mb-2">Historial de abonos:</div>
                  <div className="space-y-1.5">
                    {credit.payments.map((p: CreditPayment, idx: number) => {
                      const groupSize = p.paymentGroupId ? groupSizeById.get(p.paymentGroupId) || 0 : 0;
                      return (
                        <div key={idx} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-primary-50 rounded px-3 py-1.5 text-sm">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-gray-500">{new Date(p.paymentDate).toLocaleDateString('es-PE')}</span>
                            <span className="font-medium text-primary-700">S/ {p.amount.toFixed(2)}</span>
                            {p.paymentMethodName && (
                              <span className="text-xs bg-white border rounded px-1.5 py-0.5 text-gray-600">{p.paymentMethodName}</span>
                            )}
                            {groupSize > 1 && (
                              <span
                                className="text-[10px] inline-flex items-center gap-1 bg-amber-100 text-amber-800 rounded px-1.5 py-0.5 font-medium"
                                title="Parte de una transacción grupal"
                              >
                                <Layers size={9} /> Grupo {groupSize}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-gray-400">
                            {p.notes && <span>{p.notes}</span>}
                            {p.receivedByName && <span>por {p.receivedByName}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {credits.length === 0 && <div className="text-center py-8 text-gray-400">No hay créditos para este cliente</div>}
      </div>
      <Pagination page={page} totalPages={Math.ceil(total / 20)} onPageChange={setPage} />

      {showBatch && clientId && (
        <BatchPaymentModal
          isOpen={showBatch}
          onClose={() => setShowBatch(false)}
          clientId={clientId}
          clientName={client?.name || 'Cliente'}
          openCredits={openCredits}
        />
      )}
    </div>
  );
}

import { Link } from 'react-router-dom';
import { AlertTriangle, Archive, Loader2, Trash2, Wallet } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { Button } from '../../../shared/components/Button';
import { useAuth } from '../../../app/providers/AuthProvider';
import { canAccessView } from '../../../shared/utils/accessPolicy';
import type { Client } from '../../../shared/types';
import { useClientRemovalCheck, useDeleteClient, useUpdateClient } from '../hooks/useClients';

export type ClientRemovalMode = 'deactivate' | 'delete';

const money = (amount: number) => `S/ ${amount.toFixed(2)}`;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Inactivar o eliminar un cliente. Primero pregunta al servidor: con deuda pendiente no se puede
 * ninguna de las dos; con ventas, cotizaciones o créditos solo se puede inactivar.
 */
export function ClientRemovalDialog({ client, mode, onClose }: { client: Client | null; mode: ClientRemovalMode; onClose: () => void }) {
  const { user } = useAuth();
  const check = useClientRemovalCheck(client?.id);
  const deleteClient = useDeleteClient();
  const updateClient = useUpdateClient();
  const busy = deleteClient.isPending || updateClient.isPending;
  const info = check.data;
  const verb = mode === 'delete' ? 'eliminar' : 'inactivar';
  const canSeeCredits = canAccessView(user?.role, `/credits/client/${client?.id}`, user);

  const deactivate = async () => {
    if (!client) return;
    try { await updateClient.mutateAsync({ id: client.id, data: { isActive: false } }); onClose(); } catch { /* el hook muestra el error */ }
  };
  const remove = async () => {
    if (!client) return;
    try { await deleteClient.mutateAsync(client.id); onClose(); } catch { /* el hook muestra el error */ }
  };

  const history = info ? [
    info.sales ? plural(info.sales, 'venta', 'ventas') : '',
    info.quotes ? plural(info.quotes, 'cotización', 'cotizaciones') : '',
    info.credits ? plural(info.credits, 'crédito', 'créditos') : '',
  ].filter(Boolean) : [];
  const hasDebt = !!info && info.pendingDebt > 0;
  const keepsHistory = mode === 'delete' && !!info && !hasDebt && !info.canDelete;

  let body: React.ReactNode;
  let footer: React.ReactNode;
  const cancel = <Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button>;

  if (check.isLoading) {
    body = <div className="flex items-center gap-2 py-4 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> Revisando deudas e historial del cliente…</div>;
    footer = cancel;
  } else if (check.isError || !info) {
    body = <p className="text-sm text-red-700">No se pudo revisar el cliente. Intenta de nuevo.</p>;
    footer = <><Button variant="secondary" onClick={onClose}>Cerrar</Button><Button onClick={() => check.refetch()}>Reintentar</Button></>;
  } else if (hasDebt) {
    body = (
      <div className="space-y-3">
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Wallet size={20} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Tiene una deuda pendiente de {money(info.pendingDebt)}</p>
            <p className="mt-0.5 text-amber-800">En {plural(info.openCredits, 'crédito abierto', 'créditos abiertos')}. No se puede {verb} hasta que la deuda esté cobrada.</p>
          </div>
        </div>
      </div>
    );
    footer = (
      <>
        <Button variant="secondary" onClick={onClose}>Entendido</Button>
        {canSeeCredits && <Link to={`/credits/client/${client?.id}`} onClick={onClose} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700">Ver créditos del cliente</Link>}
      </>
    );
  } else if (keepsHistory) {
    body = (
      <div className="space-y-3 text-sm text-gray-600">
        <div className="flex gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <Archive size={20} className="mt-0.5 shrink-0 text-gray-500" aria-hidden="true" />
          <div>
            <p className="font-semibold text-gray-800">Tiene {history.join(', ')} registradas</p>
            <p className="mt-0.5">Para no perder ese historial no se puede eliminar.{client?.isActive !== false && ' Puedes inactivarlo: dejará de aparecer en el POS y en las cotizaciones, y lo puedes reactivar cuando quieras.'}</p>
          </div>
        </div>
      </div>
    );
    footer = client?.isActive !== false
      ? <>{cancel}<Button variant="danger-soft" icon={Archive} onClick={deactivate} loading={updateClient.isPending} loadingText="Inactivando…">Inactivar en su lugar</Button></>
      : <Button variant="secondary" onClick={onClose}>Entendido</Button>;
  } else if (mode === 'delete') {
    body = <p className="text-sm leading-6 text-gray-600">No tiene deudas ni movimientos registrados. Se eliminará de forma permanente y no se puede deshacer.</p>;
    footer = <>{cancel}<Button variant="danger" icon={Trash2} onClick={remove} loading={deleteClient.isPending} loadingText="Eliminando…">Eliminar cliente</Button></>;
  } else {
    body = <p className="text-sm leading-6 text-gray-600">No tiene deudas pendientes. Dejará de aparecer en el POS y en las cotizaciones; su historial se conserva y lo puedes reactivar cuando quieras.</p>;
    footer = <>{cancel}<Button variant="danger" icon={Archive} onClick={deactivate} loading={updateClient.isPending} loadingText="Inactivando…">Inactivar cliente</Button></>;
  }

  return (
    <Modal
      isOpen={!!client}
      onClose={onClose}
      closeDisabled={busy}
      title={mode === 'delete' ? 'Eliminar cliente' : 'Inactivar cliente'}
      description={<span className="flex items-center gap-1.5">{hasDebt && <AlertTriangle size={14} className="text-amber-500" aria-hidden="true" />}<span className="font-medium text-gray-700">{client?.name}</span>{client?.documentNumber && <span className="text-gray-400">· {client.documentNumber}</span>}</span>}
      footer={<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
    >
      {body}
    </Modal>
  );
}

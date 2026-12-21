import { useEffect, useState } from 'react';
import type { PurchaseOrder } from '../../../shared/types';
import { Modal } from '../../../shared/components/Modal';
import { Button } from '../../../shared/components/Button';
import { useCancelPurchaseOrder } from '../hooks/usePurchaseOrders';

const MAX_REASON = 300;

export function CancelPurchaseOrderModal({ order, onClose }: { order: PurchaseOrder | null; onClose: () => void }) {
  const cancelOrder = useCancelPurchaseOrder();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => { setReason(''); setTouched(false); }, [order?.id]);
  const missing = !reason.trim();

  const submit = async () => {
    setTouched(true);
    if (!order || missing) return;
    try {
      await cancelOrder.mutateAsync({ id: order.id, reason: reason.trim() });
      onClose();
    } catch { /* the hook shows the error; the dialog stays open */ }
  };

  return (
    <Modal
      isOpen={!!order}
      onClose={onClose}
      title={`Anular ${order?.orderNumber || 'orden de compra'}`}
      closeDisabled={cancelOrder.isPending}
      footer={(
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={cancelOrder.isPending}>Volver</Button>
          <Button variant="danger" onClick={submit} loading={cancelOrder.isPending} loadingText="Anulando...">Anular orden</Button>
        </div>
      )}
    >
      <div className="space-y-3">
        <p className="text-sm text-gray-600">
          La orden de <span className="font-semibold text-gray-800">{order?.supplier}</span> quedará anulada y ya no se podrá editar, aprobar ni convertir en compra.
        </p>
        <div>
          <label htmlFor="purchase-order-cancel-reason" className="block text-sm font-medium text-gray-700 mb-1">Motivo de la anulación <span className="text-red-500">*</span></label>
          <textarea
            id="purchase-order-cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            maxLength={MAX_REASON}
            rows={3}
            aria-invalid={touched && missing}
            aria-describedby="purchase-order-cancel-help"
            placeholder="Ej.: el proveedor no tiene stock, precios desactualizados..."
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${touched && missing ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}
          />
          <p id="purchase-order-cancel-help" className={`mt-1 text-xs ${touched && missing ? 'text-red-600' : 'text-gray-400'}`}>
            {touched && missing ? 'Indica el motivo de la anulación' : `${reason.length}/${MAX_REASON}`}
          </p>
        </div>
      </div>
    </Modal>
  );
}

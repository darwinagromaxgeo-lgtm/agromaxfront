import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import type { PurchaseOrder, SavePurchaseOrder } from '../../../shared/types';
import { apiErrorMessage } from '../../sales/utils/apiErrorMessage';
import { purchaseOrderService, type PurchaseOrderFilters } from '../services/purchaseOrderService';

const LIST_KEY = ['purchase-orders'] as const;

/** Keeps the cached detail in sync with the server answer and refreshes every list. */
function refresh(qc: QueryClient, order?: PurchaseOrder) {
  if (order?.id) qc.setQueryData(['purchase-order', order.id], order);
  qc.invalidateQueries({ queryKey: LIST_KEY });
  if (order?.id) qc.invalidateQueries({ queryKey: ['purchase-order', order.id] });
}

export function usePurchaseOrders(params?: PurchaseOrderFilters) {
  return useQuery({ queryKey: [...LIST_KEY, params], queryFn: () => purchaseOrderService.getAll(params) });
}

export function usePurchaseOrder(id?: string | null) {
  return useQuery({ queryKey: ['purchase-order', id], queryFn: () => purchaseOrderService.getById(id!), enabled: !!id });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SavePurchaseOrder) => purchaseOrderService.create(data),
    onSuccess: (order) => { refresh(qc, order); toast.success(`Orden ${order?.orderNumber || 'de compra'} creada`); },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo crear la orden de compra')),
  });
}

export function useUpdatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: SavePurchaseOrder }) => purchaseOrderService.update(id, data),
    onSuccess: (order) => { refresh(qc, order); toast.success(`Orden ${order?.orderNumber || 'de compra'} actualizada`); },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo actualizar la orden de compra')),
  });
}

export function useApprovePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => purchaseOrderService.approve(id),
    onSuccess: (order) => { refresh(qc, order); toast.success(`Orden ${order?.orderNumber || 'de compra'} aprobada`); },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo aprobar la orden de compra')),
  });
}

export function useCancelPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => purchaseOrderService.cancel(id, reason),
    onSuccess: (order) => { refresh(qc, order); toast.success(`Orden ${order?.orderNumber || 'de compra'} anulada`); },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo anular la orden de compra')),
  });
}

export function useConvertPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) => purchaseOrderService.convert(id, data),
    onSuccess: (_purchase, vars) => {
      qc.invalidateQueries({ queryKey: LIST_KEY });
      qc.invalidateQueries({ queryKey: ['purchase-order', vars.id] });
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['price-floor-alerts'] });
      qc.invalidateQueries({ queryKey: ['accounts-payable'] });
      toast.success('Compra registrada desde la orden de compra');
    },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo convertir la orden en compra')),
  });
}

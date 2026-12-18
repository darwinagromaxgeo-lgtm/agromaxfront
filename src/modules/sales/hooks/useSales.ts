import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { saleService } from '../services/saleService';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../utils/apiErrorMessage';

export function useSales(params?: any, options?: { enabled?: boolean }) {
  return useQuery({ queryKey: ['sales', params], queryFn: () => saleService.getAll(params), enabled: options?.enabled ?? true });
}
export function useCreateSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saleService.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['stock'] });
      qc.invalidateQueries({ queryKey: ['product-lots'] });
      qc.invalidateQueries({ queryKey: ['product-lots-expiring'] });
      qc.invalidateQueries({ queryKey: ['kardex'] });
      qc.invalidateQueries({ queryKey: ['cash-register-today'] });
      qc.invalidateQueries({ queryKey: ['cash-registers'] });
      qc.invalidateQueries({ queryKey: ['cash-register'] });
      qc.invalidateQueries({ queryKey: ['credits'] });
      qc.invalidateQueries({ queryKey: ['credit'] });
      toast.success('Venta registrada');
    },
    onError: (err: any) => toast.error(apiErrorMessage(err, 'No se pudo registrar la venta')),
  });
}
export function useUpdateVoucher() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: saleService.updateVoucher, onSuccess: () => { qc.invalidateQueries({ queryKey: ['sales'] }); toast.success('Comprobante actualizado'); }, onError: (err: any) => toast.error(apiErrorMessage(err, 'Error al actualizar')) });
}
export function useCancelSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saleService.cancel,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['stock'] });
      qc.invalidateQueries({ queryKey: ['product-lots'] });
      qc.invalidateQueries({ queryKey: ['product-lots-expiring'] });
      qc.invalidateQueries({ queryKey: ['kardex'] });
      qc.invalidateQueries({ queryKey: ['cash-register-today'] });
      qc.invalidateQueries({ queryKey: ['cash-registers'] });
      qc.invalidateQueries({ queryKey: ['cash-register'] });
      for (const key of ['credits', 'credit', 'stock-availability', 'stock-branches', 'billing', 'billing-detail', 'billing-credit-notes', 'credit-note-detail', 'sales-billing', 'dashboard']) qc.invalidateQueries({ queryKey: [key] });
      toast.success('Venta anulada');
    },
    onError: (err: any) => toast.error(apiErrorMessage(err, 'Error al anular')),
  });
}

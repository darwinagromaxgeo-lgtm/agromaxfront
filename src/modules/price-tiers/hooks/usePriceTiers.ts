import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { priceTierService } from '../services/priceTierService';
import toast from 'react-hot-toast';

function showError(error: any) {
  const message = error.response?.data?.message;
  toast.error((Array.isArray(message) ? message[0] : message) || 'No se pudo guardar el rango de precio');
}

export function usePriceTiers(activeOnly = true) {
  return useQuery({ queryKey: ['price-tiers', activeOnly], queryFn: () => priceTierService.getAll(activeOnly) });
}
export function useCreatePriceTier() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: priceTierService.create, onSuccess: () => { qc.invalidateQueries({ queryKey: ['price-tiers'] }); toast.success('Rango creado'); }, onError: showError });
}
export function useUpdatePriceTier() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ id, data }: { id: string; data: any }) => priceTierService.update(id, data), onSuccess: () => { qc.invalidateQueries({ queryKey: ['price-tiers'] }); toast.success('Rango actualizado'); }, onError: showError });
}
export function useRemovePriceTier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: priceTierService.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['price-tiers'] }); toast.success('Rango eliminado del catálogo'); },
    onError: showError,
  });
}

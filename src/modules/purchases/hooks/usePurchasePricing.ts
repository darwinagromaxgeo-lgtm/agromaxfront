import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../../../shared/services/api';
import { apiErrorMessage } from '../../../shared/utils/apiError';
import type { PurchasePriceRounding } from '../utils/purchasePricing';

const queryKey = ['purchase-pricing'] as const;
const path = '/settings/purchase-pricing';
type PurchasePricing = { rounding: PurchasePriceRounding };

export function usePurchasePricing() {
  return useQuery({
    queryKey,
    queryFn: (): Promise<PurchasePricing> => api.get(path).then(response => response.data.data),
  });
}

export function useSetPurchasePriceRounding() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (rounding: PurchasePriceRounding): Promise<PurchasePricing> =>
      api.put(path, { rounding }).then(response => response.data.data),
    onSuccess: pricing => {
      client.setQueryData(queryKey, pricing);
      toast.success('Redondeo de precios guardado');
    },
    onError: error => toast.error(apiErrorMessage(error, 'No se pudo guardar el redondeo de precios')),
  });
}

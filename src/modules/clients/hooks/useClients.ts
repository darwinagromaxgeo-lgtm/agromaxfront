import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientService } from '../services/clientService';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../../sales/utils/apiErrorMessage';

export function useClients(params?: any) {
  return useQuery({ queryKey: ['clients', params], queryFn: () => clientService.getAll(params) });
}
export function useClientsIncludingInactive(params?: any) {
  return useQuery({ queryKey: ['clients', 'including-inactive', params], queryFn: () => clientService.getAllIncludingInactive(params) });
}
export function useClient(id?: string) {
  return useQuery({ queryKey: ['clients', 'detail', id], queryFn: () => clientService.getById(id!), enabled: !!id });
}
export function useCreateClient() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: clientService.create, onSuccess: () => { qc.invalidateQueries({ queryKey: ['clients'] }); toast.success('Cliente creado'); }, onError: (err: any) => toast.error(apiErrorMessage(err, 'No se pudo crear el cliente')) });
}
export function useUpdateClient() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ id, data }: { id: string; data: any }) => clientService.update(id, data), onSuccess: () => { qc.invalidateQueries({ queryKey: ['clients'] }); toast.success('Cliente actualizado'); }, onError: (err: any) => toast.error(apiErrorMessage(err, 'No se pudo actualizar el cliente')) });
}
export function useClientRemovalCheck(id?: string) {
  // Siempre fresco (la deuda cambia con cada cobro). Fuera de ['clients'] para que borrar el cliente no la vuelva a pedir.
  return useQuery({ queryKey: ['client-removal-check', id], queryFn: () => clientService.removalCheck(id!), enabled: !!id, staleTime: 0, gcTime: 0 });
}
export function useDeleteClient() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => clientService.remove(id), onSuccess: () => { qc.invalidateQueries({ queryKey: ['clients'] }); toast.success('Cliente eliminado'); }, onError: (err: any) => toast.error(apiErrorMessage(err, 'No se pudo eliminar el cliente')) });
}

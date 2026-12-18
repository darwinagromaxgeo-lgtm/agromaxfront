import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { branchService } from '../services/branchService';
import { useAuth } from '../../../app/providers/AuthProvider';
import { apiErrorMessage } from '../../../shared/utils/apiError';

export function useBranches() {
  return useQuery({ queryKey: ['branches'], queryFn: branchService.getAll });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();
  const { refreshBranches } = useAuth();
  return useMutation({
    mutationFn: branchService.create,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['branches'] }); void refreshBranches().catch(() => toast.error('Sucursal guardada. Recarga la página para actualizar el selector.')); toast.success('Sucursal creada'); },
    onError: (error: any) => toast.error(apiErrorMessage(error, 'No se pudo crear la sucursal')),
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();
  const { refreshBranches } = useAuth();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => branchService.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['branches'] }); queryClient.invalidateQueries({ queryKey: ['billing-connection'] }); void refreshBranches().catch(() => toast.error('Sucursal guardada. Recarga la página para actualizar el selector.')); toast.success('Sucursal actualizada'); },
    onError: (error: any) => toast.error(apiErrorMessage(error, 'No se pudo actualizar la sucursal')),
  });
}

export function useToggleBranch() {
  const queryClient = useQueryClient();
  const { refreshBranches } = useAuth();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => branchService.setStatus(id, isActive),
    // The header selector must drop a deactivated branch (and leave it if it was the active one).
    onSuccess: (_result, { isActive }) => { queryClient.invalidateQueries({ queryKey: ['branches'] }); void refreshBranches().catch(() => toast.error('Estado guardado. Recarga la página para actualizar el selector.')); toast.success(isActive ? 'Sucursal activada' : 'Sucursal desactivada'); },
    onError: (error: any) => toast.error(apiErrorMessage(error, 'No se pudo cambiar el estado de la sucursal')),
  });
}

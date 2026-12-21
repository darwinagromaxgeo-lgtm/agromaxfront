import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { userService } from '../services/userService';
import toast from 'react-hot-toast';
import { userError } from '../utils/userError';

export function useUsers(params?: any, enabled = true) {
  return useQuery({ queryKey: ['users', params], enabled, queryFn: () => userService.getAll(params) });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: userService.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Usuario creado'); },
    onError: (err: any) => toast.error(userError(err, 'Error al crear usuario')),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => userService.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Usuario actualizado'); },
    onError: (err: any) => toast.error(userError(err, 'Error al actualizar usuario')),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => userService.changePassword(id, data),
    onSuccess: () => { toast.success('Contraseña actualizada'); },
    onError: (err: any) => toast.error(userError(err, 'No se pudo cambiar la contraseña')),
  });
}

export function useToggleUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: userService.toggleStatus,
    onSuccess: (user: any) => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success(user?.isActive === false ? 'Usuario desactivado' : user?.isActive ? 'Usuario activado' : 'Estado actualizado'); },
    onError: (err: any) => toast.error(userError(err, 'No se pudo cambiar el estado del usuario')),
  });
}

export function useSetUserPermissions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { permissions: Record<string, boolean>; canTransferStock?: boolean } }) => userService.setPermissions(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Permisos guardados'); },
    onError: (err: any) => toast.error(userError(err, 'No se pudieron guardar los permisos')),
  });
}

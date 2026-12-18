import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { companyService } from '../services/companyService';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../../../shared/utils/apiError';

export function useCompanies() {
  return useQuery({ queryKey: ['companies'], queryFn: companyService.getAll });
}
export function useCreateCompany() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: companyService.create, onSuccess: () => { qc.invalidateQueries({ queryKey: ['companies'] }); toast.success('Empresa creada'); }, onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo crear la empresa')) });
}
export function useUpdateCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => companyService.update(id, data),
    onSuccess: (_result, { data }) => { qc.invalidateQueries({ queryKey: ['companies'] }); toast.success(data?.isActive === true && Object.keys(data).length === 1 ? 'Empresa activada' : 'Empresa actualizada'); },
    onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo actualizar la empresa')),
  });
}
export function useDeleteCompany() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => companyService.delete(id), onSuccess: () => { qc.invalidateQueries({ queryKey: ['companies'] }); toast.success('Empresa desactivada'); }, onError: (err: unknown) => toast.error(apiErrorMessage(err, 'No se pudo desactivar la empresa')) });
}

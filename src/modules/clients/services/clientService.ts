import { api } from '../../../shared/services/api';

export type ClientRemovalCheck = {
  pendingDebt: number;
  openCredits: number;
  credits: number;
  sales: number;
  quotes: number;
  canDeactivate: boolean;
  canDelete: boolean;
  reason?: string;
};

export const clientService = {
  getAll: (params?: any) => api.get('/clients', { params }).then((r) => r.data.data),
  /** Incluye clientes inactivos (pantalla Clientes). Si el backend aún no admite el filtro, lista solo activos. */
  getAllIncludingInactive: (params?: any) => api.get('/clients', { params: { ...params, includeInactive: 'true' } })
    .catch((error) => error?.response?.status === 400 ? api.get('/clients', { params }) : Promise.reject(error))
    .then((r) => r.data.data),
  getById: (id: string) => api.get(`/clients/${id}`).then((r) => r.data.data),
  create: (data: any) => api.post('/clients', data).then((r) => r.data.data),
  update: (id: string, data: any) => api.put(`/clients/${id}`, data).then((r) => r.data.data),
  /** Deuda pendiente e historial: decide si se puede inactivar o eliminar. */
  removalCheck: (id: string) => api.get(`/clients/${id}/removal-check`).then((r) => r.data.data as ClientRemovalCheck),
  remove: (id: string) => api.delete(`/clients/${id}`).then((r) => r.data.data),
};

import { api } from '../../../shared/services/api';
export const clientService = {
  getAll: (params?: any) => api.get('/clients', { params }).then((r) => r.data.data),
  /** Incluye clientes inactivos (pantalla Clientes). Si el backend aún no admite el filtro, lista solo activos. */
  getAllIncludingInactive: (params?: any) => api.get('/clients', { params: { ...params, includeInactive: 'true' } })
    .catch((error) => error?.response?.status === 400 ? api.get('/clients', { params }) : Promise.reject(error))
    .then((r) => r.data.data),
  getById: (id: string) => api.get(`/clients/${id}`).then((r) => r.data.data),
  create: (data: any) => api.post('/clients', data).then((r) => r.data.data),
  update: (id: string, data: any) => api.put(`/clients/${id}`, data).then((r) => r.data.data),
};

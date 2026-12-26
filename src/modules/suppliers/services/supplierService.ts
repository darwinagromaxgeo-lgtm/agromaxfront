import type { PaginatedResponse, Supplier } from '../../../shared/types';
import { api } from '../../../shared/services/api';

interface SupplierListParams {
  search?: string;
  page?: number;
  limit?: number;
}

export const supplierService = {
  getAll: (params?: SupplierListParams): Promise<PaginatedResponse<Supplier>> =>
    api.get('/suppliers', { params }).then((r) => r.data.data),
  getByRuc: (ruc: string) => api.get(`/suppliers/ruc/${ruc}`).then((r) => r.data.data),
  create: (data: any) => api.post('/suppliers', data).then((r) => r.data.data),
};

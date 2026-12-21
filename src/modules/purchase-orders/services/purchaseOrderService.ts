import { api } from '../../../shared/services/api';
import type { PaginatedResponse, Purchase, PurchaseOrder, PurchaseOrderStatus, SavePurchaseOrder } from '../../../shared/types';

export interface PurchaseOrderFilters {
  status?: PurchaseOrderStatus;
  search?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export const purchaseOrderService = {
  getAll: (params?: PurchaseOrderFilters): Promise<PaginatedResponse<PurchaseOrder>> =>
    api.get('/purchase-orders', { params }).then((r) => r.data.data),
  getById: (id: string): Promise<PurchaseOrder> => api.get(`/purchase-orders/${id}`).then((r) => r.data.data),
  create: (data: SavePurchaseOrder): Promise<PurchaseOrder> => api.post('/purchase-orders', data).then((r) => r.data.data),
  update: (id: string, data: SavePurchaseOrder): Promise<PurchaseOrder> => api.put(`/purchase-orders/${id}`, data).then((r) => r.data.data),
  approve: (id: string): Promise<PurchaseOrder> => api.patch(`/purchase-orders/${id}/approve`).then((r) => r.data.data),
  cancel: (id: string, reason: string): Promise<PurchaseOrder> => api.patch(`/purchase-orders/${id}/cancel`, { reason }).then((r) => r.data.data),
  /** Same body as POST /purchases. Registers the purchase and marks the order as converted. */
  convert: (id: string, data: unknown): Promise<Purchase> => api.post(`/purchase-orders/${id}/convert`, data).then((r) => r.data.data),
};

import { api } from '../../../shared/services/api';
import type { CatalogCompletionInput, CatalogPendingReason, CatalogReviewResult } from '../utils/catalogReview';
import type { Product } from '../../../shared/types';
export const productService = {
  getCatalogSnapshot: async (filter: { isActive?: boolean; search?: string } = {}): Promise<{ data: Product[]; total: number }> => {
    const products: Product[] = [], seen = new Set<string>();
    for (let page = 1; ; page++) {
      const response = await api.get('/products', { params: { ...filter, page, limit: 1000, sort: 'asc', isActive: filter.isActive ?? true } });
      const result = response.data.data as { data: Product[]; total: number };
      const previous = products.length;
      for (const product of result.data) if (!seen.has(product.id)) { seen.add(product.id); products.push(product); }
      if (products.length >= result.total) return { data: products, total: products.length };
      if (products.length === previous) throw new Error('No se pudo cargar el catálogo completo. Vuelve a intentar.');
    }
  },
  getCatalogReview: (params: any): Promise<CatalogReviewResult> => api.get('/products/catalog-review', { params }).then(r => r.data.data),
  completeCatalog: (id: string, data: CatalogCompletionInput): Promise<{ product: Product; pending: CatalogPendingReason[] }> => api.put(`/products/${id}/catalog-completion`, data).then(r => r.data.data),
  getAll: (params?: any) => api.get('/products', { params }).then((r) => r.data.data),
  getById: (id: string) => api.get(`/products/${id}`).then((r) => r.data.data),
  create: (data: any) => api.post('/products', data).then((r) => r.data.data),
  update: (id: string, data: any) => api.put(`/products/${id}`, data).then((r) => r.data.data),
  delete: (id: string) => api.delete(`/products/${id}`).then((r) => r.data.data),
  getPriceFloorAlerts: () => api.get('/products/price-floor-alerts').then((r) => r.data),
  getLots: (productId: string) => api.get('/product-lots', { params: { productId, activeOnly: 'false' } }).then((r) => r.data.data),
  createLot: (data: { productId: string; companyId: string; lotNumber: string; expirationDate?: string; quantity: number }) =>
    api.post('/product-lots', data).then((r) => r.data.data),
  importExcel: (file: File): Promise<{ created: number; updated: number; errors: string[] }> => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/products/import', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
  uploadImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/products/${id}/image`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data.data as { imageUrl: string });
  },
};

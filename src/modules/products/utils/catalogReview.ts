import type { Product } from '../../../shared/types';

export type CatalogReason = 'PRICE' | 'TAX' | 'UNIT' | 'CATEGORY' | 'REVIEW';
export interface CatalogPendingReason { code: CatalogReason; label: string; }
export interface CatalogReviewRow {
  product: Product;
  pending: CatalogPendingReason[];
  quantity: number;
  price: number | null;
  priceScope: 'BRANCH' | 'BASE';
  dataStatus: 'PENDING' | 'COMPLETE';
  stockStatus: 'AVAILABLE' | 'EMPTY';
}
export interface CatalogReviewResult {
  data: CatalogReviewRow[];
  total: number;
  summary: { active: number; pending: number; complete: number; withoutStock: number };
  companyId: string;
  priceTierId: string;
}
export interface CatalogCompletionInput {
  branchId: string; companyId: string; priceTierId: string;
  expectedUpdatedAt: string | null;
  categoryId?: string; unit?: string; taxType?: string; price?: number;
}

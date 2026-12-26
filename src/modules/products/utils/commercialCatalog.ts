import type { Category, Product } from '../../../shared/types';
import { categoryAndDescendants } from '../../../shared/utils/categoryScope';
import { resolveProductPrice } from '../../../shared/utils/productPrice';

type CatalogProduct = Pick<Product, 'id' | 'name' | 'presentation' | 'unit' | 'imageUrl'> & {
  category: string;
  price?: number;
};

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export function commercialCatalogRows(products: Product[], categories: Category[], filters: {
  search: string; categoryId: string; companyId: string; branchId: string; tierId?: string;
}): CatalogProduct[] {
  const names = new Map(categories.map(category => [category.id, category.name]));
  const categoryIds = categoryAndDescendants(categories, filters.categoryId);
  const term = normalize(filters.search);
  return products.filter(product =>
    product.isActive && product.catalogStatus !== 'PENDING_REVIEW'
    && (!filters.categoryId || categoryIds.has(product.categoryId))
    && normalize(`${product.name} ${product.presentation ?? ''}`).includes(term),
  ).map(product => {
    const price = filters.tierId
      ? resolveProductPrice(product, filters.tierId, filters.companyId, filters.branchId)
      : undefined;
    return {
      id: product.id, name: product.name, presentation: product.presentation, unit: product.unit, imageUrl: product.imageUrl,
      category: names.get(product.categoryId) || 'Sin categoría',
      price: price && price > 0 ? price : undefined,
    };
  }).sort((a, b) => a.category.localeCompare(b.category, 'es') || a.name.localeCompare(b.name, 'es'));
}

export type CommercialCatalogRow = ReturnType<typeof commercialCatalogRows>[number];

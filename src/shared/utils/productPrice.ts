import type { Product } from '../types';

export function resolveProductPrice(product: Product, tierId: string, companyId: string, branchId?: string): number | undefined {
  if (!product.prices?.length) return undefined;
  const branchCompany = product.prices.find((p) => p.priceTierId === tierId && p.branchId === branchId && p.companyId === companyId);
  if (branchCompany) return branchCompany.price;
  const branchGlobal = product.prices.find((p) => p.priceTierId === tierId && p.branchId === branchId && !p.companyId);
  if (branchGlobal) return branchGlobal.price;
  const byCompany = product.prices.find((p) =>
    p.priceTierId === tierId && p.companyId === companyId && !p.branchId,
  );
  if (byCompany) return byCompany.price;
  const global = product.prices.find((p) =>
    p.priceTierId === tierId && !p.companyId && !p.branchId,
  );
  return global?.price;
}

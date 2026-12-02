import type { Branch, Category, PriceTier, Product } from '../../../shared/types';
import { extractPresentation, productBaseName, productPresentation, productNameWithPresentation } from '../../../shared/utils/productPresentation';

export interface NewProductForm {
  name: string; presentation?: string; categoryId: string; unit: string; taxType: string; companyId: string;
  prices: Record<string, string>; stock: string; billingEnabled: boolean; tracksLot: boolean;
  description: string; location: string; control: string; cultivo: string; dosis: string;
  activeIngredients: { name: string; concentration: string }[];
}
export type NewProductErrors = Record<string, string>;
const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[—–-]/g, ' ').replace(/\s+/g, ' ');
export const duplicateProductName = (name: string, product: Product) => {
  if (normalize(name) === normalize(product.name)) return true;
  const requested = extractPresentation(name), existing = productPresentation(product);
  return !!requested && !!existing && requested.key === existing.key && productBaseName(name) === productBaseName(product.name);
};
export const literalProductSearch = (name: string) => name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function duplicateProductSearch(name: string) {
  const accents: Record<string, string> = { a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]', o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]' };
  const base = productBaseName(name);
  return base ? base.split(' ').map(word => word === 'hidrasol' ? 'h[iíy]dr[aá]s[oó]l' : [...word].map(letter => accents[letter] || literalProductSearch(letter)).join('')).join('.*') : literalProductSearch(name);
}
export const activeProductTiers = (tiers: PriceTier[]) => tiers.filter(tier => tier.isActive).sort((a, b) => a.priority - b.priority);
export const mainProductTier = (tiers: PriceTier[]) => tiers.find(tier => normalize(tier.name) === 'minorista') || tiers[0];

export function pendingNewProductFields(form: NewProductForm, categories: Category[], mainTier?: PriceTier) {
  const pending: string[] = [];
  if (!form.presentation?.trim() && !extractPresentation(form.name)) pending.push('presentación');
  const category = categories.find(item => item.id === form.categoryId);
  if (!category?.isActive || normalize(category.name) === 'por clasificar') pending.push('categoría');
  if (!form.unit || form.unit === 'PENDIENTE') pending.push('unidad');
  if (!['GRAVADO', 'EXONERADO', 'INAFECTO'].includes(form.taxType)) pending.push('IGV');
  if (!mainTier || !form.prices[mainTier.id]?.trim() || !(Number(form.prices[mainTier.id]) > 0)) pending.push('precio de venta');
  return pending;
}

export function newProductErrors(form: NewProductForm, pending: boolean, categories: Category[], tiers: PriceTier[]): NewProductErrors {
  const errors: NewProductErrors = {};
  if (!form.name.trim()) errors.name = 'Escribe el nombre y la presentación del producto';
  else if (form.name.trim().length > 200) errors.name = 'El nombre admite hasta 200 caracteres';
  const namedSize = extractPresentation(form.name), selectedSize = extractPresentation(form.presentation || '');
  if (namedSize && selectedSize && namedSize.key !== selectedSize.key) errors.presentation = 'El tamaño del nombre y la presentación elegida son distintos. Revisa ambos';
  if (productNameWithPresentation(form.name, form.presentation || '').length > 200) errors.name = 'Acorta el nombre para incluir también la presentación';
  if (!form.companyId) errors.companyId = 'Selecciona la empresa de esta sucursal';
  const main = mainProductTier(tiers);
  if (!pending) {
    for (const missing of pendingNewProductFields(form, categories, main)) {
      const key = missing === 'presentación' ? 'presentation' : missing === 'categoría' ? 'categoryId' : missing === 'unidad' ? 'unit' : missing === 'IGV' ? 'taxType' : 'price';
      errors[key] = missing === 'precio de venta' ? 'Ingresa un precio de venta mayor a cero' : `Completa ${missing} o guarda el producto como pendiente`;
    }
  }
  for (const tier of tiers) {
    const value = form.prices[tier.id]?.trim();
    if (value && (!Number.isFinite(Number(value)) || Number(value) <= 0 || Number(value) > 1e9 || Math.abs(Number(value) * 100 - Math.round(Number(value) * 100)) > 1e-6)) errors[tier.id === main?.id ? 'price' : `price:${tier.id}`] = 'Escribe un precio válido con hasta 2 decimales';
  }
  const stock = form.stock.trim() === '' ? 0 : Number(form.stock);
  if (!Number.isFinite(stock) || stock < 0 || stock > 1e12 || Math.abs(stock * 1e6 - Math.round(stock * 1e6)) > 1e-3) errors.stock = 'Ingresa una cantidad válida desde cero y con hasta 6 decimales';
  else if (form.tracksLot && stock > 0) errors.stock = 'Deja el stock inicial en cero. Registra luego el lote desde Stock o Compras';
  return errors;
}

export function buildNewProductInput(form: NewProductForm, branch: Branch, pending: boolean, categories: Category[], tiers: PriceTier[]) {
  const errors = newProductErrors(form, pending, categories, tiers);
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
  const input: Record<string, unknown> = {
    name: productNameWithPresentation(form.name, form.presentation || ''), branchId: branch.id, unit: form.unit || 'PENDIENTE', taxType: form.taxType,
    billingEnabled: form.billingEnabled, tracksLot: form.tracksLot,
    prices: tiers.filter(tier => form.prices[tier.id]?.trim()).map(tier => ({ priceTierId: tier.id, price: Number(form.prices[tier.id]), companyId: form.companyId, branchId: branch.id })),
    activeIngredients: form.activeIngredients.filter(item => item.name.trim()).map(item => ({ name: item.name.trim(), concentration: item.concentration.trim() })),
  };
  if (form.categoryId) input.categoryId = form.categoryId;
  const presentation = form.presentation?.trim() || extractPresentation(form.name)?.label;
  if (presentation) input.presentation = presentation;
  if (pending) input.saveAsPending = true;
  for (const key of ['description', 'location', 'control', 'cultivo', 'dosis'] as const) if (form[key].trim()) input[key] = form[key].trim();
  if (Number(form.stock) > 0) input.initialStocks = [{ companyId: form.companyId, quantity: Number(form.stock) }];
  return input;
}

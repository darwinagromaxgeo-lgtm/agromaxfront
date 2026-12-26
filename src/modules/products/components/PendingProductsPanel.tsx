import { SelectField } from '../../../shared/components/SelectField';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, RefreshCw, Search } from 'lucide-react';
import type { Branch, Category, Company, PriceTier } from '../../../shared/types';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import { Pagination } from '../../../shared/components/Pagination';
import { StockCountModal } from '../../stock/components/StockCountModal';
import { formatStockQuantity } from '../../stock/utils/stockAdjustment';
import { productService } from '../services/productService';
import type { CatalogReviewRow } from '../utils/catalogReview';
import { ProductCompletionModal } from './ProductCompletionModal';

interface Props { branch: Branch; companies: Company[]; tiers: PriceTier[]; categories: Category[]; units: { value: string; label: string }[]; canManage: boolean; }
const field = 'min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm';
export function PendingProductsPanel({ branch, companies, tiers, categories, units, canManage }: Props) {
  const activeTiers = tiers.filter(tier => tier.isActive).sort((a, b) => a.priority - b.priority);
  const [companyId, setCompanyId] = useState('');
  const [priceTierId, setPriceTierId] = useState('');
  const [filters, setFilters] = useState({ search: '', reason: '', availability: '', status: 'PENDING', page: 1 });
  const [target, setTarget] = useState<CatalogReviewRow | null>(null);
  const [countTarget, setCountTarget] = useState<CatalogReviewRow | null>(null);
  const search = useDebounce(filters.search);
  useEffect(() => { if (!companies.some(company => company.id === companyId)) setCompanyId(companies.find(company => company.id === branch.defaultCompanyId)?.id || companies[0]?.id || ''); }, [companies, companyId, branch.defaultCompanyId]);
  useEffect(() => { if (!activeTiers.some(tier => tier.id === priceTierId)) setPriceTierId(activeTiers[0]?.id || ''); }, [activeTiers, priceTierId]);
  const query = useQuery({
    queryKey: ['product-catalog-review', branch.id, companyId, priceTierId, filters.reason, filters.availability, filters.status, filters.page, search],
    queryFn: () => productService.getCatalogReview({ companyId, priceTierId, search: search || undefined, reason: filters.reason || undefined, availability: filters.availability || undefined, status: filters.status, page: filters.page, limit: 20 }),
    enabled: !!companyId && !!priceTierId,
    staleTime: 15000,
  });
  const total = query.data?.total || 0;
  useEffect(() => { if (query.data && filters.page > Math.max(1, Math.ceil(total / 20))) setFilters(previous => ({ ...previous, page: Math.max(1, Math.ceil(total / 20)) })); }, [total, filters.page, query.data]);
  const update = (patch: Partial<typeof filters>) => { setTarget(null); setCountTarget(null); setFilters(previous => ({ ...previous, ...patch, page: 1 })); };
  const company = companies.find(item => item.id === companyId);
  const tier = activeTiers.find(item => item.id === priceTierId);
  const summary = query.data?.summary;
  return <section aria-label="Productos por completar" className="space-y-4">
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-semibold text-gray-900">Por completar · {branch.name}</h2><p className="mt-1 text-sm text-gray-700">Revisa qué datos faltan para vender cada producto en esta sucursal. El saldo de inventario se muestra por separado.</p></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Por completar', summary?.pending], ['Datos completos', summary?.complete], ['Sin stock', summary?.withoutStock], ['Productos activos', summary?.active]].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 text-2xl font-bold text-gray-900">{value ?? '—'}</p></div>)}</div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-xs font-medium text-gray-600">Empresa<SelectField aria-label="Empresa de pendientes" className={`${field} mt-1 w-full`} value={companyId} onChange={event => { setCompanyId(event.target.value); update({}); }}>{companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField></label>
      <label className="text-xs font-medium text-gray-600">Rango de precio<SelectField aria-label="Rango de pendientes" className={`${field} mt-1 w-full`} value={priceTierId} onChange={event => { setPriceTierId(event.target.value); update({}); }}>{activeTiers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField></label>
      <label className="text-xs font-medium text-gray-600">Datos<SelectField aria-label="Estado de los datos" className={`${field} mt-1 w-full`} value={filters.status} onChange={event => update({ status: event.target.value })}><option value="PENDING">Por completar</option><option value="ALL">Todos los activos</option></SelectField></label>
      <label className="text-xs font-medium text-gray-600">Pendiente<SelectField aria-label="Motivo pendiente" className={`${field} mt-1 w-full`} value={filters.reason} onChange={event => update({ reason: event.target.value })}><option value="">Todos los motivos</option><option value="PRICE">Falta precio</option><option value="TAX">IGV por confirmar</option><option value="UNIT">Unidad por confirmar</option><option value="CATEGORY">Categoría por completar</option><option value="REVIEW">Revisión pendiente</option></SelectField></label>
      <label className="text-xs font-medium text-gray-600">Inventario<SelectField aria-label="Stock de pendientes" className={`${field} mt-1 w-full`} value={filters.availability} onChange={event => update({ availability: event.target.value })}><option value="">Con y sin stock</option><option value="AVAILABLE">Con stock</option><option value="EMPTY">Sin stock</option></SelectField></label>
      <label className="text-xs font-medium text-gray-600">Buscar producto<div className="relative mt-1"><Search size={16} className="absolute left-3 top-3 text-gray-400" /><input aria-label="Buscar productos por completar" value={filters.search} onChange={event => update({ search: event.target.value })} className={`${field} w-full pl-9`} placeholder="Nombre del producto" /></div></label>
    </div>
    <div className="flex items-center justify-between gap-2 text-sm text-gray-500"><p>{total} {total === 1 ? 'producto encontrado' : 'productos encontrados'} · {tier?.name || 'Selecciona un rango'}</p><button type="button" disabled={query.isFetching || !companyId || !priceTierId} onClick={() => query.refetch()} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-gray-700 disabled:opacity-50"><RefreshCw size={15} /> Actualizar</button></div>
    {(!companyId || !priceTierId) ? <p className="rounded-lg border bg-white p-6 text-sm text-gray-600">Se necesita una empresa y un rango de precio activos para revisar el catálogo.</p>
      : query.isError ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">No se pudo revisar el catálogo. <button type="button" onClick={() => query.refetch()} className="font-semibold underline">Volver a intentar</button></div>
      : query.isPending ? <p role="status" className="p-8 text-center text-gray-500">Revisando productos…</p>
      : !query.data?.data.length ? <div className="rounded-xl border bg-white p-8 text-center"><CheckCircle2 className="mx-auto mb-2 text-primary-600" /><p className="font-medium text-gray-800">No hay productos que coincidan con estos filtros</p><p className="mt-1 text-sm text-gray-500">Puedes revisar todos los activos o cambiar el motivo y el inventario.</p></div>
      : <div className="space-y-3">{query.data.data.map(row => <article key={row.product.id} className="flex flex-col gap-4 rounded-xl border bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1"><h3 className="break-words font-semibold text-gray-900">{row.product.name}</h3><p className="mt-1 text-xs text-gray-500">{categories.find(category => category.id === row.product.categoryId)?.name || 'Sin categoría'} · {row.product.unit}</p><div className="mt-2 flex flex-wrap gap-1.5">{row.pending.length ? row.pending.map(reason => <span key={reason.code} className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">{reason.label}</span>) : <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">Datos completos</span>}</div></div>
        <div className="flex flex-wrap items-center gap-4 lg:gap-6"><div><p className="text-xs text-gray-500">{tier?.name}</p><p className="font-semibold text-gray-900">{row.price != null && row.price > 0 ? `S/ ${row.price.toFixed(2)}` : 'Sin precio'}</p>{row.price != null && row.price > 0 && row.priceScope === 'BASE' && <span className="text-xs text-gray-500">Precio base</span>}</div><div><p className="text-xs text-gray-500">Stock · {branch.name}</p><p className="font-semibold text-gray-900">{formatStockQuantity(row.quantity)}</p><span className={`text-xs ${row.quantity > 0 ? 'text-primary-700' : 'text-gray-500'}`}>{row.quantity > 0 ? 'Con stock' : 'Sin stock'}</span></div></div>
        {canManage && <div className="flex flex-wrap gap-2 lg:w-44 lg:shrink-0"><button type="button" onClick={() => setTarget(row)} className="w-full rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white">{row.pending.length ? 'Completar datos' : 'Revisar datos'}</button><button type="button" onClick={() => setCountTarget(row)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium text-gray-700"><ClipboardList size={15} /> Registrar conteo</button></div>}
      </article>)}</div>}
    <Pagination page={filters.page} totalPages={Math.ceil(total / 20)} onPageChange={page => setFilters(previous => ({ ...previous, page }))} />
    {target && company && tier && canManage && <ProductCompletionModal key={target.product.id} row={target} branchId={branch.id} branchName={branch.name} companyId={companyId} companyName={company.name} priceTierId={priceTierId} priceTierName={tier.name} categories={categories} units={units} onClose={() => setTarget(null)} />}
    {countTarget && company && canManage && <StockCountModal companies={[company]} products={[countTarget.product]} categories={categories} companyId={companyId} branchName={branch.name} onClose={() => setCountTarget(null)} />}
  </section>;
}

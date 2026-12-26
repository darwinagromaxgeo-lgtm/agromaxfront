import { SelectField } from '../../../shared/components/SelectField';
import { useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, CheckCircle2, ChevronDown, Info, Package } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { SearchableSelect } from '../../../shared/components/SearchableSelect';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import type { Branch, Category, Company, PriceTier, Product } from '../../../shared/types';
import { ProductNameDictation } from './ProductNameDictation';
import { useCreateProduct } from '../hooks/useProducts';
import { productService } from '../services/productService';
import { PRESENTATION_OPTIONS, extractPresentation, productNameWithPresentation } from '../../../shared/utils/productPresentation';
import { activeProductTiers, buildNewProductInput, duplicateProductName, duplicateProductSearch, mainProductTier, newProductErrors, pendingNewProductFields, type NewProductErrors, type NewProductForm } from '../utils/newProduct';

interface Props {
  branch: Branch; companies: Company[]; categories: Category[]; tiers: PriceTier[];
  units: { value: string; label: string }[];
  onClose: () => void; onCreated: (product: Product) => void;
}
const field = 'mt-1.5 w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 disabled:bg-gray-50';
const taxOptions = [['PENDIENTE', 'Elegir después'], ['GRAVADO', 'Gravado · IGV 18%'], ['EXONERADO', 'Exonerado'], ['INAFECTO', 'Inafecto']];
const presentations = PRESENTATION_OPTIONS.map(value => ({ value, label: value }));

export function NewProductModal({ branch, companies, categories, tiers, units, onClose, onCreated }: Props) {
  const [origin] = useState(branch);
  const branchCompanies = companies.filter(company => company.isActive && origin.companyIds.includes(company.id));
  const activeTiers = activeProductTiers(tiers), mainTier = mainProductTier(activeTiers);
  const initialCompany = branchCompanies.find(company => company.id === origin.defaultCompanyId) || branchCompanies[0];
  const [form, setForm] = useState<NewProductForm>({ name: '', categoryId: '', unit: 'Unidad', taxType: 'PENDIENTE', companyId: initialCompany?.id || '', prices: {}, stock: '', billingEnabled: true, tracksLot: false, description: '', location: '', control: '', cultivo: '', dosis: '', activeIngredients: [] });
  const [errors, setErrors] = useState<NewProductErrors>({});
  const [error, setError] = useState('');
  const [voicePending, setVoicePending] = useState(false);
  const formId = useId(), htmlForm = useRef<HTMLFormElement>(null), saving = useRef(false);
  const create = useCreateProduct();
  const companyId = form.companyId || initialCompany?.id || '';
  const companyAvailable = branchCompanies.some(company => company.id === companyId);
  const currentForm = { ...form, companyId };
  const branchChanged = origin.id !== branch.id;
  const fullName = productNameWithPresentation(form.name, form.presentation || '');
  const search = useDebounce(form.name.trim());
  const matches = useQuery({
    queryKey: ['products', 'create-matches', search], enabled: search.length >= 3,
    queryFn: async () => {
      const params = { search: duplicateProductSearch(search) };
      const [active, inactive] = await Promise.all([productService.getCatalogSnapshot({ ...params, isActive: true }), productService.getCatalogSnapshot({ ...params, isActive: false })]);
      return [...active.data, ...inactive.data] as Product[];
    },
    staleTime: 15000, retry: false,
  });
  const duplicates = matches.data || [];
  const exact = duplicates.find(product => duplicateProductName(fullName, product));
  const pending = pendingNewProductFields(currentForm, categories, mainTier);
  const busy = create.isPending;
  const blocked = voicePending || busy || matches.isFetching || matches.isError || form.name.trim() !== search || branchChanged || !companyAvailable || !!exact;
  const close = () => { if (!saving.current) onClose(); };
  const edit = <K extends keyof NewProductForm>(key: K, value: NewProductForm[K]) => {
    setForm(previous => ({ ...previous, [key]: value })); setError('');
    setErrors(previous => { const next = { ...previous }; delete next[key]; return next; });
  };
  const editPrice = (tier: PriceTier, value: string) => {
    setForm(previous => ({ ...previous, prices: { ...previous.prices, [tier.id]: value } }));
    setErrors(previous => { const next = { ...previous }; delete next[tier.id === mainTier?.id ? 'price' : `price:${tier.id}`]; return next; }); setError('');
  };
  const errorText = (name: string) => errors[name] && <p id={`${formId}-${name}-error`} className="mt-1 text-xs text-red-700">{errors[name]}</p>;
  const inputClass = (name: string) => `${field} ${errors[name] ? 'border-red-400' : 'border-gray-300'}`;
  const focusInvalid = () => {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const input = htmlForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const details = input?.closest('details'); if (details) details.open = true;
      input?.focus();
    }, 0);
  };
  const submit = async (asPending: boolean) => {
    if (saving.current || blocked) return;
    const validation = newProductErrors(currentForm, asPending, categories, activeTiers);
    setErrors(validation); setError('');
    if (Object.keys(validation).length) { setError('Revisa los campos marcados para continuar'); focusInvalid(); return; }
    saving.current = true;
    try {
      const product = await create.mutateAsync(buildNewProductInput(currentForm, origin, asPending, categories, activeTiers));
      onCreated(product);
    } catch (failure: any) {
      const raw = failure.response?.data?.message;
      setError(Array.isArray(raw) ? raw.join('. ') : raw || failure.message || 'No se pudo guardar. Lo que escribiste se conserva');
      if (failure.response?.status === 409 && String(Array.isArray(raw) ? raw.join(' ') : raw).toLocaleLowerCase().includes('nombre')) setErrors(previous => ({ ...previous, name: 'Ese nombre ya está registrado. Revisa la ficha existente' }));
    } finally { saving.current = false; }
  };
  const footer = <div className="space-y-3">
    <div role="status" className={`flex items-start gap-2 text-xs ${pending.length ? 'text-amber-800' : 'text-primary-800'}`}>{pending.length ? <Info size={16} className="shrink-0" /> : <CheckCircle2 size={16} className="shrink-0" />}<p>{pending.length ? `Por completar: ${pending.join(', ')}. Puedes guardar y terminar después.` : `Datos completos · Stock inicial: ${form.stock.trim() || '0'}.`}</p></div>
    <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={close} className="rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 disabled:opacity-50">Cancelar</button><div className="flex flex-1 flex-wrap justify-end gap-2"><button type="button" disabled={blocked} onClick={() => submit(true)} className="flex-1 rounded-xl border border-primary-300 px-3 py-2.5 text-sm font-semibold text-primary-700 disabled:opacity-50 sm:flex-none">Guardar pendiente</button><button type="submit" form={formId} disabled={blocked} className="flex-1 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 sm:flex-none">{busy ? 'Guardando…' : 'Crear producto'}</button></div></div>
  </div>;
  return <Modal isOpen onClose={close} closeDisabled={busy} title="Nuevo producto" size="xl" footer={footer} description={<p className="mt-1 text-sm text-gray-500">Completa lo principal. Los detalles adicionales son opcionales.</p>}>
    <form id={formId} ref={htmlForm} noValidate onSubmit={event => { event.preventDefault(); void submit(false); }} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50 p-3"><div className="flex items-center gap-2 text-sm text-primary-900"><Building2 size={18} /><div><p className="font-semibold">{origin.name}</p><p className="text-xs">{branchCompanies.find(company => company.id === companyId)?.name || 'Sin empresa disponible'}</p></div></div>{branchCompanies.length > 1 && <label className="text-xs font-medium text-primary-900">Empresa<SelectField aria-label="Empresa del nuevo producto" className="ml-2 rounded-lg border border-primary-200 bg-white px-2 py-2 text-sm" value={companyId} disabled={busy} onChange={event => edit('companyId', event.target.value)}>{branchCompanies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</SelectField></label>}</div>
      {branchChanged && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Este formulario corresponde a {origin.name}. Vuelve a esa sucursal para guardar los datos que has escrito.</p>}
      {!companyAvailable && <p role="alert" className="text-sm text-red-700">Selecciona una empresa activa de la sucursal para registrar productos.</p>}
      <fieldset disabled={busy} className="space-y-4">
        <ProductNameDictation nameHint={form.name} disabled={busy || branchChanged} onPendingChange={setVoicePending} onApply={(name, presentation) => {
          setForm(previous => ({ ...previous, name, presentation: presentation || '' })); setErrors(previous => { const next = { ...previous }; delete next.name; delete next.presentation; return next; }); setError('');
        }} />
        <label className="block text-sm font-semibold text-gray-800" htmlFor={`${formId}-name`}>Nombre del producto <span className="text-red-600">*</span><input id={`${formId}-name`} aria-label="Nombre y presentación" spellCheck={false} autoCorrect="off" autoCapitalize="off" aria-invalid={!!errors.name} aria-describedby={errors.name ? `${formId}-name-error` : undefined} autoFocus autoComplete="off" maxLength={200} className={inputClass('name')} value={form.name} placeholder="Ej. MIBEKNOCK" onChange={event => edit('name', event.target.value)} /><span className="mt-1 block text-xs font-normal text-gray-500">Escribe la marca o nombre. El tamaño se indica en Presentación.</span>{errorText('name')}</label>
        <div className="text-sm font-medium text-gray-700">
          <span>Presentación</span>
          <SearchableSelect ariaLabel="Presentación del nuevo producto" options={presentations} allowCustom minChars={0}
            value={form.presentation || ''} onChange={value => edit('presentation', value)}
            invalid={!!errors.presentation} maxLength={100} className={`${inputClass('presentation')} !pr-8`}
            placeholder={extractPresentation(form.name)?.label || 'Ej. 500 ml, 1 L, 50 kg…'} />
          <span className="mt-1 block text-xs font-normal text-gray-500">Elige un tamaño o escribe otro. La unidad de venta indica cómo se cuentan las existencias.</span>
          {errorText('presentation')}
          {form.name.trim() && <p className="mt-1 text-xs font-normal text-primary-800">Se registrará como: {fullName}</p>}
        </div>
        {!!duplicates.length && <div className={`rounded-xl border p-3 text-sm ${exact ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}><p className="font-semibold">{exact ? 'Este producto ya está registrado' : 'Revisa estos productos antes de crear otro'}</p><ul className="mt-2 space-y-1">{duplicates.slice(0, 5).map(product => <li key={product.id}><a href={`/products?tab=${product.isActive ? 'active' : 'inactive'}&q=${encodeURIComponent(product.name)}`} target="_blank" rel="noreferrer" className="underline">{product.name}</a>{!product.isActive && <span className="ml-1 text-xs">· Desactivado</span>}</li>)}</ul><p className="mt-2 text-xs">Las fichas se abren en otra pestaña para conservar este formulario.</p></div>}
        {(matches.isFetching || form.name.trim() !== search) && <p role="status" className="text-xs text-gray-600">Comprobando nombres y presentaciones similares…</p>}
        {matches.isError && <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">No se pudo comprobar si hay productos parecidos. <button type="button" onClick={() => matches.refetch()} className="font-semibold underline">Volver a comprobar</button></div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-gray-700">Categoría<SelectField aria-label="Categoría del nuevo producto" aria-invalid={!!errors.categoryId} className={inputClass('categoryId')} value={form.categoryId} onChange={event => edit('categoryId', event.target.value)}><option value="">Elegir después</option>{categories.filter(category => category.isActive && category.name.trim().toLocaleLowerCase() !== 'por clasificar').map(category => <option key={category.id} value={category.id}>{category.parentId ? `${categories.find(parent => parent.id === category.parentId)?.name || ''} › ` : ''}{category.name}</option>)}</SelectField>{errorText('categoryId')}</label>
          <label className="block text-sm font-medium text-gray-700">Tipo de IGV<SelectField aria-label="IGV del nuevo producto" aria-invalid={!!errors.taxType} className={inputClass('taxType')} value={form.taxType} onChange={event => edit('taxType', event.target.value)}>{taxOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>{errorText('taxType')}</label>
        </div>
        <div className="grid gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-gray-800">Precio de venta (S/)<input aria-label="Precio principal del nuevo producto" aria-invalid={!!errors.price} type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" disabled={!mainTier} className={inputClass('price')} placeholder="Ej. 55.00" value={mainTier ? form.prices[mainTier.id] || '' : ''} onChange={event => { if (mainTier) editPrice(mainTier, event.target.value); }} /><span className="mt-1 block text-xs font-normal text-gray-500">{mainTier?.name || 'Sin rango activo'} · Precio final, con IGV cuando corresponda.</span>{errorText('price')}</label>
          <label className="block text-sm font-semibold text-gray-800">Stock inicial <span className="font-normal text-gray-400">(opcional)</span><input aria-label="Stock inicial del nuevo producto" aria-invalid={!!errors.stock} type="number" inputMode="decimal" min="0" max="1000000000000" step="0.000001" className={inputClass('stock')} placeholder="0" value={form.stock} onChange={event => edit('stock', event.target.value)} /><span className="mt-1 block text-xs font-normal text-gray-500">Saldo para {origin.name}. Vacío o cero: sin existencias.</span>{errorText('stock')}</label>
          <p className="flex gap-2 text-xs text-gray-600 sm:col-span-2"><Package size={16} className="shrink-0" />{form.unit === 'Unidad' ? 'Se vende por unidad: un frasco, una bolsa o un saco cuenta como 1. Puedes cambiarlo en los detalles.' : `Unidad de venta: ${form.unit}.`}</p>
        </div>
        {form.tracksLot && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Con control de lotes, crea la ficha con stock inicial en cero. Después registra las existencias y sus lotes desde Stock o Compras.</p>}
        {activeTiers.length > 1 && <details className="rounded-xl border border-gray-200 p-3"><summary className="cursor-pointer text-sm font-medium text-gray-700">Otros precios <span className="font-normal text-gray-400">· Opcional</span></summary><div className="mt-3 grid gap-3 sm:grid-cols-2">{activeTiers.filter(tier => tier.id !== mainTier?.id).map(tier => <label key={tier.id} className="text-sm text-gray-700">{tier.name} (S/)<input aria-label={`Precio ${tier.name} del nuevo producto`} aria-invalid={!!errors[`price:${tier.id}`]} className={inputClass(`price:${tier.id}`)} type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="Sin configurar" value={form.prices[tier.id] || ''} onChange={event => editPrice(tier, event.target.value)} />{errorText(`price:${tier.id}`)}</label>)}</div></details>}
        <details className="rounded-xl border border-gray-200 p-3"><summary className="flex cursor-pointer items-center justify-between text-sm font-medium text-gray-700">Detalles adicionales <span className="flex items-center gap-2 text-xs font-normal text-gray-400">Opcional <ChevronDown size={15} /></span></summary><div className="mt-4 space-y-4">
          <label className="block text-sm text-gray-700">Unidad de venta<SelectField aria-label="Unidad del nuevo producto" aria-invalid={!!errors.unit} className={inputClass('unit')} value={form.unit} onChange={event => edit('unit', event.target.value)}><option value="Unidad">Por unidad · frasco, bolsa o saco</option><option value="PENDIENTE">Unidad por confirmar</option>{units.filter(unit => unit.value.toLocaleLowerCase() !== 'unidad' && unit.value !== 'PENDIENTE').map(unit => <option key={unit.value} value={unit.value}>{unit.label}</option>)}</SelectField>{errorText('unit')}</label>
          <label className="block text-sm text-gray-700">Descripción<textarea aria-label="Descripción del nuevo producto" className={field} rows={2} value={form.description} onChange={event => edit('description', event.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">{([['location', 'Ubicación', 'Ej. Estante B-3'], ['control', 'Control', 'Ej. Fungicida'], ['cultivo', 'Cultivo', 'Ej. Arroz'], ['dosis', 'Dosis', 'Ej. 2 L/ha']] as const).map(([key, label, placeholder]) => <label key={key} className="block text-sm text-gray-700">{label}<input aria-label={`${label} del nuevo producto`} className={field} placeholder={placeholder} value={form[key]} onChange={event => edit(key, event.target.value)} /></label>)}</div>
          <div><div className="flex items-center justify-between gap-2 text-sm text-gray-700"><span>Ingredientes activos</span><button type="button" onClick={() => edit('activeIngredients', [...form.activeIngredients, { name: '', concentration: '' }])} className="font-medium text-primary-700">+ Agregar ingrediente</button></div>{form.activeIngredients.map((ingredient, index) => <div className="mt-2 flex items-center gap-2" key={index}><input aria-label={`Ingrediente ${index + 1} del nuevo producto`} className={field} placeholder="Nombre" value={ingredient.name} onChange={event => edit('activeIngredients', form.activeIngredients.map((item, position) => position === index ? { ...item, name: event.target.value } : item))} /><input aria-label={`Concentración ${index + 1} del nuevo producto`} className={field} placeholder="Concentración" value={ingredient.concentration} onChange={event => edit('activeIngredients', form.activeIngredients.map((item, position) => position === index ? { ...item, concentration: event.target.value } : item))} /><button type="button" aria-label={`Quitar ingrediente ${index + 1}`} onClick={() => edit('activeIngredients', form.activeIngredients.filter((_, position) => position !== index))} className="mt-1 text-red-600">×</button></div>)}</div>
          <label className="flex items-start gap-2 text-sm text-gray-700"><input type="checkbox" aria-label="Control de lotes del nuevo producto" checked={form.tracksLot} onChange={event => edit('tracksLot', event.target.checked)} className="mt-1" /><span>Controlar lotes y vencimiento</span></label>
          <label className="flex items-start gap-2 text-sm text-gray-700"><input type="checkbox" aria-label="Comprobantes del nuevo producto" checked={form.billingEnabled} onChange={event => edit('billingEnabled', event.target.checked)} className="mt-1" /><span>Habilitado para boletas y facturas<span className="block text-xs text-gray-500">Al desmarcarlo, se usará en notas de venta y cotizaciones.</span></span></label>
        </div></details>
      </fieldset>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </form>
  </Modal>;
}

import { SelectField } from '../../../shared/components/SelectField';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Modal } from '../../../shared/components/Modal';
import type { Category } from '../../../shared/types';
import type { CatalogCompletionInput, CatalogReviewRow } from '../utils/catalogReview';
import { productService } from '../services/productService';

const field = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400';
interface Props {
  row: CatalogReviewRow; branchId: string; branchName: string; companyId: string; companyName: string;
  priceTierId: string; priceTierName: string; categories: Category[]; units: { value: string; label: string }[];
  onClose: () => void;
}
export function ProductCompletionModal(props: Props) {
  const { row, categories, units, branchId, companyId, priceTierId, onClose } = props;
  const [current, setCurrent] = useState(row);
  const initial = (value: CatalogReviewRow) => ({ categoryId: value.product.categoryId || '', unit: value.product.unit || 'PENDIENTE', taxType: value.product.taxType || 'PENDIENTE', price: value.price == null ? '' : String(value.price) });
  const [form, setForm] = useState(() => initial(row));
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: CatalogCompletionInput) => productService.completeCatalog(current.product.id, input),
    onSuccess: async result => {
      await Promise.all(['products', 'product-catalog-review', 'stock-availability', 'price-floor-alerts'].map(key => client.invalidateQueries({ queryKey: [key] })));
      toast.success(result.pending.length ? 'Datos guardados. Quedan campos por completar' : 'Datos del producto completos');
      onClose();
    },
    onError: (failure: any) => {
      const message = failure.response?.data?.message;
      setError(Array.isArray(message) ? message.join('. ') : message || 'No se pudieron guardar los datos. Lo que escribiste se conserva');
      if (failure.response?.status === 409) setConflict(true);
    },
  });
  const reload = async () => {
    setReloading(true);
    try {
      const latest = await productService.getCatalogReview({ companyId, priceTierId, status: 'ALL', search: current.product.name, limit: 100 });
      const match = latest.data.find(item => item.product.id === current.product.id);
      if (!match) throw new Error('El producto ya no está disponible. Cierra el formulario y actualiza la lista');
      setCurrent(match); setForm(initial(match)); setError(''); setConflict(false);
    } catch (failure: any) { setError(failure.message || 'No se pudieron cargar los datos actuales'); }
    finally { setReloading(false); }
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (save.isPending || conflict) return;
    setError('');
    const input: CatalogCompletionInput = { branchId, companyId, priceTierId, expectedUpdatedAt: current.product.updatedAt || null };
    if (form.categoryId !== current.product.categoryId && form.categoryId) input.categoryId = form.categoryId;
    if (form.unit !== current.product.unit) input.unit = form.unit;
    if (form.taxType !== current.product.taxType) input.taxType = form.taxType;
    if (form.price !== '' && Number(form.price) !== current.price) input.price = Number(form.price);
    save.mutate(input);
  };
  const pending = (code: string) => current.pending.some(reason => reason.code === code);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial(current));
  const validCategories = categories.filter(category => category.isActive && category.id !== current.product.catalogImport?.pendingCategoryId && category.name.trim().toLocaleLowerCase() !== 'por clasificar');
  const unitOptions = units.some(unit => unit.value === form.unit) || form.unit === 'PENDIENTE' ? units : [{ value: form.unit, label: form.unit }, ...units];
  return <Modal isOpen onClose={onClose} closeDisabled={save.isPending || reloading} title="Completar datos del producto" size="lg" description={<p className="mt-1 text-sm text-gray-500">{props.branchName} · {props.companyName}</p>}>
    <form onSubmit={submit} className="space-y-5">
      <div><p className="font-semibold text-gray-900">{current.product.name}</p><div className="mt-2 flex flex-wrap gap-2">{current.pending.map(reason => <span key={reason.code} className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">{reason.label}</span>)}</div></div>
      <fieldset disabled={save.isPending || reloading} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Categoría {pending('CATEGORY') && <span className="text-amber-700">· Pendiente</span>}<SelectField aria-label="Categoría del producto" className={field} value={form.categoryId} onChange={event => setForm({ ...form, categoryId: event.target.value })}>
          <option value="">Seleccionar categoría</option>
          {!validCategories.some(category => category.id === form.categoryId) && form.categoryId && <option value={form.categoryId}>Categoría por completar</option>}
          {validCategories.map(category => <option key={category.id} value={category.id}>{category.parentId ? `${categories.find(parent => parent.id === category.parentId)?.name || ''} › ` : ''}{category.name}</option>)}
        </SelectField></label>
        <label className="text-sm font-medium text-gray-700">Unidad de venta {pending('UNIT') && <span className="text-amber-700">· Pendiente</span>}<SelectField aria-label="Unidad del producto" className={field} value={form.unit} onChange={event => setForm({ ...form, unit: event.target.value })}><option value="PENDIENTE">Unidad por confirmar</option>{unitOptions.map(unit => <option key={unit.value} value={unit.value}>{unit.label}</option>)}</SelectField></label>
        <label className="text-sm font-medium text-gray-700">Afectación de IGV {pending('TAX') && <span className="text-amber-700">· Pendiente</span>}<SelectField aria-label="IGV del producto" className={field} value={form.taxType} onChange={event => setForm({ ...form, taxType: event.target.value })}><option value="PENDIENTE">Por confirmar</option><option value="GRAVADO">Gravado (IGV 18%)</option><option value="EXONERADO">Exonerado</option><option value="INAFECTO">Inafecto</option></SelectField></label>
        <label className="text-sm font-medium text-gray-700">Precio {props.priceTierName} (S/) {pending('PRICE') && <span className="text-amber-700">· Pendiente</span>}<input aria-label="Precio de venta" className={field} type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" value={form.price} placeholder="Por completar" onChange={event => setForm({ ...form, price: event.target.value })} /><span className="mt-1 block text-xs font-normal text-gray-500">El precio que ingreses se aplicará a {props.branchName} · {props.companyName}.{current.price != null && current.priceScope === 'BASE' ? ' Se muestra el precio base vigente.' : ''}</span></label>
      </fieldset>
      <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">Categoría, unidad e IGV corresponden a la ficha compartida del producto. Las existencias se registran desde «Registrar conteo».</p>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}{conflict && <button type="button" disabled={reloading} onClick={reload} className="mt-2 block font-semibold underline">{reloading ? 'Cargando…' : 'Cargar datos actuales y revisar'}</button>}</div>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={save.isPending || reloading} onClick={onClose} className="rounded-lg border px-4 py-2 text-sm font-medium">Cancelar</button><button type="submit" disabled={save.isPending || conflict || reloading || (!dirty && !pending('REVIEW'))} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{save.isPending ? 'Guardando…' : 'Guardar datos'}</button></div>
    </form>
  </Modal>;
}

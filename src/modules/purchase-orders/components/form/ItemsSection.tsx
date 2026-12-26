import { SelectField } from '../../../../shared/components/SelectField';
import { Package, Plus, Trash2 } from 'lucide-react';
import type { Product, PurchaseOrderTaxType } from '../../../../shared/types';
import { SearchableSelect } from '../../../../shared/components/SearchableSelect';
import { numberToWords } from '../../../quotes/utils/numberToWords';
import { formAmounts, newOrderItem, type OrderFormItem, type OrderFormState } from '../../utils/purchaseOrderForm';
import { TAX_TYPE_LABEL, formatMoney } from '../../utils/purchaseOrderLabels';
import { FormSection, inputClass, labelClass } from './FormSection';

type Fields = Pick<OrderFormState, 'items' | 'priceIncludesIgv' | 'currency'>;
const TAX_TYPES: PurchaseOrderTaxType[] = ['GRAVADO', 'EXONERADO', 'INAFECTO'];
const asTaxType = (value?: string): PurchaseOrderTaxType => (TAX_TYPES.includes(value as PurchaseOrderTaxType) ? value as PurchaseOrderTaxType : 'GRAVADO');

export function ItemsSection({ value, onChange, products, knownNames }: {
  value: Fields;
  onChange: (patch: Partial<Fields>) => void;
  products: Product[];
  /** Names of products already in the order (they may be inactive now and missing from the catalog). */
  knownNames: Record<string, string>;
}) {
  const productMap = new Map(products.map(product => [product.id, product]));
  const options = products.filter(p => p.isActive !== false).map(p => ({ value: p.id, label: p.name, sublabel: [p.presentation, p.unit].filter(Boolean).join(' · ') }));
  for (const [id, name] of Object.entries(knownNames)) if (!options.some(o => o.value === id)) options.push({ value: id, label: name, sublabel: '' });
  const amounts = formAmounts(value);
  const money = (amount: number) => formatMoney(amount, value.currency);
  const priceLabel = value.priceIncludesIgv ? 'P. unit. con IGV' : 'P. unit. sin IGV';

  const update = (key: string, patch: Partial<OrderFormItem>) => onChange({ items: value.items.map(item => (item.key === key ? { ...item, ...patch } : item)) });
  const pickProduct = (key: string, productId: string) => update(key, { productId, taxType: asTaxType(productMap.get(productId)?.taxType) });
  const remove = (key: string) => onChange({ items: value.items.length > 1 ? value.items.filter(item => item.key !== key) : [newOrderItem()] });
  const add = () => onChange({ items: [...value.items, newOrderItem()] });

  return (
    <FormSection
      title={`Productos (${value.items.length})`}
      description="Del catálogo. El IGV solo se aplica a los productos gravados"
      icon={Package}
    >
      <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3">
        <input type="checkbox" checked={value.priceIncludesIgv} onChange={(e) => onChange({ priceIncludesIgv: e.target.checked })} className="mt-0.5 h-4 w-4 accent-primary-600" />
        <span>
          <span className="block text-sm font-medium text-gray-800">Precios incluyen IGV</span>
          <span className="block text-xs text-gray-500">{value.priceIncludesIgv ? 'Escribe el precio unitario tal como figura en la cotización, con IGV.' : 'Escribe el precio unitario sin IGV; el 18% se suma a los gravados.'}</span>
        </span>
      </label>

      <ol className="space-y-3">
        {value.items.map((item, index) => {
          const line = amounts.lines[index];
          const product = productMap.get(item.productId);
          const prefix = `po-item-${item.key}`;
          return (
            <li key={item.key} className="rounded-xl border border-gray-200 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-gray-500">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-600 text-[11px] font-bold text-white">{index + 1}</span>
                  {product?.unit && <span>Unidad: {product.unit}</span>}
                </span>
                <button type="button" onClick={() => remove(item.key)} aria-label={`Quitar producto ${index + 1}`} title="Quitar producto" className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700">
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(220px,2.4fr)_100px_130px_170px_130px] lg:items-end">
                <div className="col-span-2 lg:col-span-1">
                  <span className={labelClass}>Producto <span className="text-red-500">*</span></span>
                  <div className="mt-1"><SearchableSelect options={options} value={item.productId} onChange={(productId) => pickProduct(item.key, productId)} placeholder="Buscar producto..." minChars={1} ariaLabel={`Producto de la línea ${index + 1}`} className="!px-3 !py-2 !rounded-lg" /></div>
                </div>
                <div>
                  <label htmlFor={`${prefix}-qty`} className={labelClass}>Cantidad <span className="text-red-500">*</span></label>
                  <input id={`${prefix}-qty`} type="number" inputMode="decimal" min="0" step="0.001" value={item.quantity} onChange={(e) => update(item.key, { quantity: e.target.value })} placeholder="0" className={inputClass} />
                </div>
                <div>
                  <label htmlFor={`${prefix}-price`} className={labelClass}>{priceLabel} <span className="text-red-500">*</span></label>
                  <input id={`${prefix}-price`} type="number" inputMode="decimal" min="0" step="0.0001" value={item.unitPrice} onChange={(e) => update(item.key, { unitPrice: e.target.value })} placeholder="0.00" className={inputClass} />
                </div>
                <div>
                  <label htmlFor={`${prefix}-tax`} className={labelClass}>Afectación IGV</label>
                  <SelectField id={`${prefix}-tax`} value={item.taxType} onChange={(e) => update(item.key, { taxType: asTaxType(e.target.value) })} className={`${inputClass} bg-white`}>
                    {TAX_TYPES.map(type => <option key={type} value={type}>{TAX_TYPE_LABEL[type]}</option>)}
                  </SelectField>
                </div>
                <div>
                  <span className={labelClass}>Importe</span>
                  <div className="mt-1 rounded-lg bg-gray-50 px-3 py-2 text-right text-sm font-semibold tabular-nums text-gray-800">{money(line.total)}</div>
                </div>
              </div>
              <p className="mt-2 text-xs text-gray-500">Base {money(line.subtotal)} + IGV {money(line.igv)} = {money(line.total)}</p>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={add} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-primary-300 px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 sm:w-auto">
        <Plus size={16} aria-hidden="true" /> Agregar producto
      </button>

      <div className="mt-4 flex flex-col gap-3 border-t border-gray-100 pt-4 md:flex-row md:items-start md:justify-between">
        <p className="text-xs text-gray-600 md:max-w-md"><span className="font-semibold">Son: </span>{numberToWords(amounts.total, value.currency)}</p>
        <dl className="w-full space-y-1.5 text-sm md:w-72" aria-live="polite">
          <div className="flex justify-between text-gray-600"><dt>Subtotal</dt><dd className="tabular-nums">{money(amounts.subtotal)}</dd></div>
          <div className="flex justify-between text-gray-600"><dt>IGV (18%)</dt><dd className="tabular-nums">{money(amounts.igv)}</dd></div>
          <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-primary-700"><dt>Total</dt><dd className="tabular-nums">{money(amounts.total)}</dd></div>
        </dl>
      </div>
    </FormSection>
  );
}

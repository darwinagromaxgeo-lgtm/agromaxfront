import { useState } from 'react';
import { Loader2, Search, UserRound, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Supplier } from '../../../../shared/types';
import { SearchableSelect } from '../../../../shared/components/SearchableSelect';
import { useRucLookup } from '../../../../shared/hooks/useLookup';
import { useCreateSupplier, useSupplierByRuc, useSuppliers } from '../../../suppliers/hooks/useSuppliers';
import type { OrderFormState } from '../../utils/purchaseOrderForm';
import { ORDER_TEXT_LIMITS } from '../../utils/purchaseOrderForm';
import { FormSection, inputClass, labelClass } from './FormSection';

type SupplierFields = Pick<OrderFormState, 'supplierId' | 'supplier' | 'supplierRuc' | 'supplierContact' | 'supplierPhone' | 'supplierEmail'>;

/**
 * Supplier picked from the catalog, or found by RUC the same way the purchase form does it:
 * first the local catalog, then SUNAT (registering the supplier so it can be picked next time).
 */
export function SupplierSection({ value, onChange }: { value: SupplierFields; onChange: (patch: Partial<SupplierFields>) => void }) {
  const { data: suppliersData } = useSuppliers({ limit: 500 });
  const suppliers: Supplier[] = Array.isArray(suppliersData?.data) ? suppliersData.data : Array.isArray(suppliersData) ? suppliersData : [];
  const supplierByRuc = useSupplierByRuc();
  const rucLookup = useRucLookup();
  const createSupplier = useCreateSupplier();
  const [searching, setSearching] = useState(false);
  const linked = !!value.supplierId;

  const options = suppliers.filter(s => s.isActive !== false).map(s => ({ value: s.id, label: s.businessName, sublabel: s.ruc }));
  if (value.supplierId && !options.some(o => o.value === value.supplierId)) options.push({ value: value.supplierId, label: value.supplier, sublabel: value.supplierRuc });

  const pick = (supplier: Pick<Supplier, 'id' | 'businessName' | 'ruc' | 'phone'>) => onChange({
    supplierId: supplier.id, supplier: supplier.businessName, supplierRuc: supplier.ruc || '', supplierPhone: value.supplierPhone || supplier.phone || '',
  });

  const pickFromCatalog = (id: string) => {
    const supplier = suppliers.find(s => s.id === id);
    if (supplier) pick(supplier);
  };

  const lookup = async () => {
    const ruc = value.supplierRuc.trim();
    if (!/^\d{11}$/.test(ruc)) { toast.error('El RUC debe tener 11 dígitos'); return; }
    setSearching(true);
    try {
      try {
        const local = await supplierByRuc.mutateAsync(ruc);
        if (local?.id) { pick(local); toast.success('Proveedor encontrado en el sistema'); return; }
      } catch { /* not in the local catalog */ }
      const result = await rucLookup.mutateAsync(ruc);
      if (result.razonSocial) {
        const created = await createSupplier.mutateAsync({ ruc, businessName: result.razonSocial, address: result.direccion || '' });
        onChange({ supplierId: created?.id || '', supplier: result.razonSocial, supplierRuc: ruc });
        toast.success('Proveedor encontrado en SUNAT y registrado');
      }
    } catch { /* the lookup hooks show the error */ } finally {
      setSearching(false);
    }
  };

  const unlink = () => onChange({ supplierId: '', supplier: '', supplierRuc: '' });

  return (
    <FormSection title="Proveedor" description="Del catálogo de proveedores o buscado por RUC en SUNAT" icon={UserRound}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {linked ? (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50 p-3 sm:col-span-2">
            <div className="min-w-0">
              <p className="font-semibold text-primary-900">{value.supplier}</p>
              <p className="text-sm text-primary-800">RUC: {value.supplierRuc || '—'}</p>
            </div>
            <button type="button" onClick={unlink} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-gray-600 hover:bg-white hover:text-red-600">
              <X size={14} aria-hidden="true" /> Cambiar
            </button>
          </div>
        ) : (
          <>
            <div className="sm:col-span-2">
              <span className={labelClass}>Buscar en el catálogo</span>
              <div className="mt-1">
                <SearchableSelect options={options} value="" onChange={pickFromCatalog} placeholder="Nombre o RUC del proveedor..." minChars={1} ariaLabel="Buscar proveedor en el catálogo" className="!px-3 !py-2 !rounded-lg" />
              </div>
            </div>
            <div>
              <label htmlFor="po-supplier-ruc" className={labelClass}>RUC</label>
              <div className="mt-1 flex gap-2">
                <input id="po-supplier-ruc" inputMode="numeric" maxLength={11} value={value.supplierRuc}
                  onChange={(e) => onChange({ supplierRuc: e.target.value.replace(/\D/g, '').slice(0, 11) })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!searching) void lookup(); } }}
                  placeholder="11 dígitos" className={`${inputClass} !mt-0 min-w-0`} />
                <button type="button" onClick={lookup} disabled={value.supplierRuc.length !== 11 || searching} aria-label="Buscar proveedor por RUC"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary-200 px-3 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50">
                  {searching ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Search size={15} aria-hidden="true" />} Buscar
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="po-supplier-name" className={labelClass}>Razón social <span className="text-red-500">*</span></label>
              <input id="po-supplier-name" value={value.supplier} maxLength={ORDER_TEXT_LIMITS.supplier} onChange={(e) => onChange({ supplier: e.target.value })} placeholder="Nombre del proveedor" className={inputClass} />
            </div>
          </>
        )}
        <div>
          <label htmlFor="po-supplier-contact" className={labelClass}>Persona de contacto</label>
          <input id="po-supplier-contact" value={value.supplierContact} maxLength={ORDER_TEXT_LIMITS.supplierContact} onChange={(e) => onChange({ supplierContact: e.target.value })} placeholder="Nombre del vendedor" className={inputClass} />
        </div>
        <div>
          <label htmlFor="po-supplier-phone" className={labelClass}>Teléfono</label>
          <input id="po-supplier-phone" type="tel" inputMode="tel" value={value.supplierPhone} maxLength={ORDER_TEXT_LIMITS.supplierPhone} onChange={(e) => onChange({ supplierPhone: e.target.value })} placeholder="Teléfono o celular" className={inputClass} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="po-supplier-email" className={labelClass}>Correo</label>
          <input id="po-supplier-email" type="email" inputMode="email" value={value.supplierEmail} onChange={(e) => onChange({ supplierEmail: e.target.value })} placeholder="ventas@proveedor.com" className={inputClass} />
        </div>
      </div>
    </FormSection>
  );
}

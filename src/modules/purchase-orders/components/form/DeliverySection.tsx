import { Loader2, MapPin, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useRucLookup } from '../../../../shared/hooks/useLookup';
import type { OrderFormState } from '../../utils/purchaseOrderForm';
import { ORDER_TEXT_LIMITS } from '../../utils/purchaseOrderForm';
import { FormSection, inputClass, labelClass } from './FormSection';

type Fields = Pick<OrderFormState, 'deliveryPlace' | 'deliveryAddress' | 'transport' | 'transportRuc' | 'transportAddress'>;

export function DeliverySection({ value, onChange, companyAddress }: { value: Fields; onChange: (patch: Partial<Fields>) => void; companyAddress?: string }) {
  const rucLookup = useRucLookup();
  const searchCarrier = async () => {
    if (!/^\d{11}$/.test(value.transportRuc)) { toast.error('Ingresa los 11 dígitos del RUC del transportista'); return; }
    try {
      const result = await rucLookup.mutateAsync(value.transportRuc);
      onChange({ ...(result.razonSocial ? { transport: result.razonSocial } : {}), ...(result.direccion ? { transportAddress: result.direccion } : {}) });
    } catch { /* the hook shows the error; manual entry remains available */ }
  };

  return (
    <FormSection title="Entrega y transporte" description="Dónde se entrega y quién lo transporta" icon={MapPin}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="po-delivery-place" className={labelClass}>Lugar de entrega</label>
          <input id="po-delivery-place" value={value.deliveryPlace} maxLength={ORDER_TEXT_LIMITS.deliveryPlace} onChange={(e) => onChange({ deliveryPlace: e.target.value })} placeholder="Almacén, tienda o referencia" className={inputClass} />
        </div>
        <div>
          <label htmlFor="po-delivery-address" className={labelClass}>Dirección de entrega</label>
          <input id="po-delivery-address" value={value.deliveryAddress} maxLength={ORDER_TEXT_LIMITS.deliveryAddress} onChange={(e) => onChange({ deliveryAddress: e.target.value })} placeholder={companyAddress || 'Dirección donde se recibe el pedido'} className={inputClass} />
          {companyAddress && !value.deliveryAddress && (
            <button type="button" onClick={() => onChange({ deliveryAddress: companyAddress })} className="mt-1 text-xs font-medium text-primary-700 hover:underline">Usar la dirección de la empresa</button>
          )}
        </div>
        <div>
          <label htmlFor="po-transport-ruc" className={labelClass}>RUC del transportista</label>
          <div className="mt-1 flex gap-2">
            <input id="po-transport-ruc" inputMode="numeric" maxLength={11} value={value.transportRuc} disabled={rucLookup.isPending}
              onChange={(e) => onChange({ transportRuc: e.target.value.replace(/\D/g, '').slice(0, 11) })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!rucLookup.isPending) void searchCarrier(); } }}
              placeholder="Opcional" className={`${inputClass} !mt-0 min-w-0`} />
            <button type="button" onClick={searchCarrier} disabled={value.transportRuc.length !== 11 || rucLookup.isPending} aria-label="Buscar transportista por RUC en SUNAT"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary-200 px-3 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50">
              {rucLookup.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Search size={15} aria-hidden="true" />} Buscar
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="po-transport" className={labelClass}>Transportista</label>
          <input id="po-transport" value={value.transport} maxLength={ORDER_TEXT_LIMITS.transport} disabled={rucLookup.isPending} onChange={(e) => onChange({ transport: e.target.value })} placeholder="Directo (a cargo del proveedor)" className={inputClass} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="po-transport-address" className={labelClass}>Dirección del transportista</label>
          <input id="po-transport-address" value={value.transportAddress} maxLength={ORDER_TEXT_LIMITS.transportAddress} disabled={rucLookup.isPending} onChange={(e) => onChange({ transportAddress: e.target.value })} placeholder="Agencia o sucursal (opcional)" className={inputClass} />
        </div>
      </div>
    </FormSection>
  );
}

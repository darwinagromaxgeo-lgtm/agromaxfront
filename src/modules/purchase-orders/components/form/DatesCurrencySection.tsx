import { CalendarDays, Loader2, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTipoCambio } from '../../../../shared/hooks/useLookup';
import type { OrderFormState } from '../../utils/purchaseOrderForm';
import { FormSection, SegmentedChoice, inputClass, labelClass } from './FormSection';

type Fields = Pick<OrderFormState, 'issueDate' | 'quotationValidUntil' | 'expectedDeliveryDate' | 'currency' | 'exchangeRate'>;

export function DatesCurrencySection({ value, onChange }: { value: Fields; onChange: (patch: Partial<Fields>) => void }) {
  const tipoCambio = useTipoCambio();
  // Same rate the purchase form uses: SUNAT "venta" for the issue date.
  const fetchRate = (date = value.issueDate) => tipoCambio.mutate(date || undefined, {
    onSuccess: (data) => onChange({ exchangeRate: String(data.venta) }),
    onError: () => toast.error('No se pudo obtener el tipo de cambio. Escríbelo a mano'),
  });
  const changeCurrency = (currency: 'PEN' | 'USD') => {
    onChange({ currency });
    if (currency === 'USD' && !value.exchangeRate) fetchRate();
  };

  return (
    <FormSection title="Fechas y moneda" description="Emisión, vigencia de la cotización y entrega" icon={CalendarDays}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="po-issue-date" className={labelClass}>Emisión <span className="text-red-500">*</span></label>
          <input id="po-issue-date" type="date" required value={value.issueDate} onChange={(e) => onChange({ issueDate: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor="po-quotation-valid" className={labelClass}>Validez de la cotización</label>
          <input id="po-quotation-valid" type="date" min={value.issueDate || undefined} value={value.quotationValidUntil} onChange={(e) => onChange({ quotationValidUntil: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor="po-expected-delivery" className={labelClass}>Entrega esperada</label>
          <input id="po-expected-delivery" type="date" min={value.issueDate || undefined} value={value.expectedDeliveryDate} onChange={(e) => onChange({ expectedDeliveryDate: e.target.value })} className={inputClass} />
        </div>
        <div className="sm:col-span-2">
          <span className={labelClass}>Moneda</span>
          <SegmentedChoice label="Moneda" value={value.currency} onChange={changeCurrency} options={[{ value: 'PEN', label: 'S/ Soles' }, { value: 'USD', label: 'US$ Dólares' }]} />
        </div>
        {value.currency === 'USD' && (
          <div>
            <label htmlFor="po-exchange-rate" className={labelClass}>Tipo de cambio (S/ por US$) <span className="text-red-500">*</span></label>
            <div className="mt-1 flex gap-2">
              <input id="po-exchange-rate" type="number" inputMode="decimal" min="0" step="0.0001" value={value.exchangeRate} onChange={(e) => onChange({ exchangeRate: e.target.value })} placeholder="0.0000" className={`${inputClass} !mt-0 min-w-0`} />
              <button type="button" onClick={() => fetchRate()} disabled={tipoCambio.isPending} aria-label="Consultar tipo de cambio SUNAT de la fecha de emisión" title="Consultar T.C. SUNAT"
                className="inline-flex shrink-0 items-center rounded-lg border border-gray-200 px-3 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                {tipoCambio.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </FormSection>
  );
}

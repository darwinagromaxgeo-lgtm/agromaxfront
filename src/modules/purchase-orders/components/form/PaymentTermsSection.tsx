import { CreditCard } from 'lucide-react';
import type { PurchaseOrderPaymentForm } from '../../../../shared/types';
import type { OrderFormState } from '../../utils/purchaseOrderForm';
import { PAYMENT_FORM_LABEL, PURCHASE_ORDER_CREDIT_DAYS, addDaysToDate, formatOrderDate } from '../../utils/purchaseOrderLabels';
import { FormSection, SegmentedChoice, inputClass, labelClass } from './FormSection';

type Fields = Pick<OrderFormState, 'paymentForm' | 'creditDays' | 'issueDate'>;

export function PaymentTermsSection({ value, onChange }: { value: Fields; onChange: (patch: Partial<Fields>) => void }) {
  const credit = value.paymentForm !== 'CONTADO';
  const days = Number(value.creditDays);
  const dueDate = credit && Number.isInteger(days) && days > 0 ? addDaysToDate(value.issueDate, days) : '';
  const changeForm = (paymentForm: PurchaseOrderPaymentForm) => onChange({ paymentForm, ...(paymentForm !== 'CONTADO' && !value.creditDays ? { creditDays: '30' } : {}) });

  return (
    <FormSection title="Condiciones de pago" description="Forma de pago y plazo acordado con el proveedor" icon={CreditCard}>
      <div className="space-y-4">
        <div>
          <span className={labelClass}>Forma de pago</span>
          <SegmentedChoice label="Forma de pago" value={value.paymentForm} onChange={changeForm}
            options={(['CONTADO', 'CREDITO', 'LETRA'] as const).map(option => ({ value: option, label: PAYMENT_FORM_LABEL[option] }))} />
        </div>
        {credit && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-3">
            <label htmlFor="po-credit-days" className={labelClass}>Días de crédito <span className="text-red-500">*</span></label>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input id="po-credit-days" type="number" inputMode="numeric" min="1" max="365" step="1" value={value.creditDays}
                onChange={(e) => onChange({ creditDays: e.target.value })} className={`${inputClass} !mt-0 w-24`} />
              <div role="group" aria-label="Plazos frecuentes" className="flex flex-wrap gap-1.5">
                {PURCHASE_ORDER_CREDIT_DAYS.map(option => (
                  <button key={option} type="button" aria-pressed={value.creditDays === String(option)} onClick={() => onChange({ creditDays: String(option) })}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${value.creditDays === String(option) ? 'border-orange-400 bg-white text-orange-700' : 'border-orange-200 text-orange-700 hover:bg-orange-100'}`}>
                    {option} días
                  </button>
                ))}
              </div>
            </div>
            {dueDate && <p className="mt-2 text-xs text-orange-800">Vence aprox. el {formatOrderDate(dueDate)} (contado desde la emisión).</p>}
          </div>
        )}
      </div>
    </FormSection>
  );
}

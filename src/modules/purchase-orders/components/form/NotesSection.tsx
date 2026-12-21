import { NotebookPen } from 'lucide-react';
import type { OrderFormState } from '../../utils/purchaseOrderForm';
import { ORDER_TEXT_LIMITS } from '../../utils/purchaseOrderForm';
import { PURCHASE_ORDER_CONDITIONS } from '../../utils/purchaseOrderLabels';
import { FormSection, inputClass, labelClass } from './FormSection';

type Fields = Pick<OrderFormState, 'requestedBy' | 'notes'>;

export function NotesSection({ value, onChange }: { value: Fields; onChange: (patch: Partial<Fields>) => void }) {
  return (
    <FormSection title="Solicitud y observaciones" description="Aparecen en el PDF que recibe el proveedor" icon={NotebookPen}>
      <div className="space-y-4">
        <div className="sm:max-w-md">
          <label htmlFor="po-requested-by" className={labelClass}>Solicitado por</label>
          <input id="po-requested-by" value={value.requestedBy} maxLength={ORDER_TEXT_LIMITS.requestedBy} onChange={(e) => onChange({ requestedBy: e.target.value })} placeholder="Nombre de quien pide la compra" className={inputClass} />
        </div>
        <div>
          <label htmlFor="po-notes" className={labelClass}>Observaciones</label>
          <textarea id="po-notes" rows={3} value={value.notes} maxLength={ORDER_TEXT_LIMITS.notes} onChange={(e) => onChange({ notes: e.target.value })}
            placeholder="Instrucciones de entrega, condiciones especiales u otras indicaciones" className={inputClass} />
          <p className="mt-1 text-right text-[11px] text-gray-400">{value.notes.length}/{ORDER_TEXT_LIMITS.notes}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
          <p className="mb-1.5 font-semibold text-gray-700">Condiciones de entrega (se imprimen siempre)</p>
          <ol className="list-decimal space-y-1 pl-4">{PURCHASE_ORDER_CONDITIONS.map(condition => <li key={condition}>{condition}</li>)}</ol>
        </div>
      </div>
    </FormSection>
  );
}

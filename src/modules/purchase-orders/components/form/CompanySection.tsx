import { Building2 } from 'lucide-react';
import type { Company } from '../../../../shared/types';
import { PickerSelect } from '../../../../shared/components/PickerSelect';
import { FormSection, labelClass } from './FormSection';

export function CompanySection({ companies, value, onChange }: { companies: Company[]; value: string; onChange: (companyId: string) => void }) {
  const selected = companies.find(company => company.id === value);
  return (
    <FormSection title="Empresa que compra" description="RUC a cuyo nombre se emite la orden y que recibe la mercadería" icon={Building2}>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <div>
          <span className={labelClass}>Empresa <span className="text-red-500">*</span></span>
          <PickerSelect label="Empresa que compra" value={value} onChange={onChange} className="mt-1"
            options={[{ value: '', label: 'Seleccionar empresa' }, ...companies.map(company => ({ value: company.id, label: company.name, hint: `RUC ${company.ruc}` }))]} />
        </div>
        {selected && (
          <div className="rounded-lg bg-primary-50 p-3 text-sm text-primary-900">
            <p className="font-semibold">{selected.name}</p>
            <p>RUC: {selected.ruc}</p>
            {selected.address && <p className="mt-1 text-xs">{selected.address}</p>}
          </div>
        )}
      </div>
    </FormSection>
  );
}

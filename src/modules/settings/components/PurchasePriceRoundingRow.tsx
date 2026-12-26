import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { Button } from '../../../shared/components/Button';
import { usePurchasePricing, useSetPurchasePriceRounding } from '../../purchases/hooks/usePurchasePricing';
import { purchasePriceRoundingLabels, type PurchasePriceRounding } from '../../purchases/utils/purchasePricing';
import { SettingRow } from './SettingRow';

const examples: Record<PurchasePriceRounding, string> = {
  EXACT: 'S/ 100.62',
  DOWN: 'S/ 100',
  UP: 'S/ 101',
};

export function PurchasePriceRoundingRow() {
  const pricing = usePurchasePricing();
  const save = useSetPurchasePriceRounding();
  const [draft, setDraft] = useState<PurchasePriceRounding | null>(null);
  const saved = pricing.data?.rounding;
  const selection = draft ?? saved;

  return (
    <SettingRow
      icon={Calculator}
      title="Redondeo de precios de venta"
      description="Se aplica a los precios sugeridos en Compras para todas las sucursales."
      control={
        pricing.isPending ? <span role="status" className="text-sm text-gray-500">Cargando…</span>
          : !saved ? <Button variant="secondary" size="sm" onClick={() => void pricing.refetch()}>Volver a cargar</Button>
            : <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Redondeo de precios de venta"
                value={selection}
                onChange={event => setDraft(event.target.value as PurchasePriceRounding)}
                disabled={save.isPending}
                className="min-h-8 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800"
              >
                {Object.entries(purchasePriceRoundingLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label} · {examples[value as PurchasePriceRounding]}</option>
                ))}
              </select>
              <Button
                size="sm"
                disabled={!draft || draft === saved}
                loading={save.isPending}
                onClick={() => { if (draft) save.mutate(draft, { onSuccess: () => setDraft(null) }); }}
              >
                Guardar
              </Button>
            </div>
      }
      footer={saved ? (
        <p className="text-xs text-gray-600">
          Puedes escribir un precio exacto por producto. Si bajar al sol entero dejaría el precio por debajo del mínimo, se mantiene el importe con decimales.
        </p>
      ) : pricing.isError ? <p role="alert" className="text-xs text-red-700">No se pudo cargar el redondeo de precios.</p> : undefined}
    />
  );
}

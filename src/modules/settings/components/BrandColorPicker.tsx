import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Check, Palette, Plus } from 'lucide-react';
import { Button } from '../../../shared/components/Button';
import { apiErrorMessage } from '../../../shared/utils/apiError';
import { APPEARANCE_QUERY_KEY, appearanceService, useAppearance, type Appearance } from '../../../shared/branding/useAppearance';
import { applyBrandColor, contrastWithWhite, DEFAULT_BRAND_COLOR, MIN_BRAND_CONTRAST } from '../../../shared/branding/theme';
import { SettingRow } from './SettingRow';

export const BRAND_PRESETS = [
  { color: '#08883d', name: 'Verde Agromax' },
  { color: '#166534', name: 'Verde bosque' },
  { color: '#0f766e', name: 'Turquesa' },
  { color: '#1d4ed8', name: 'Azul' },
  { color: '#1e3a8a', name: 'Azul marino' },
  { color: '#6d28d9', name: 'Morado' },
  { color: '#9f1239', name: 'Vino' },
  { color: '#c2410c', name: 'Naranja tierra' },
  { color: '#334155', name: 'Gris pizarra' },
];

/** System color row: previews live on the whole interface, saved for every user and branch. */
export function BrandColorRow() {
  const qc = useQueryClient();
  const { data, isLoading } = useAppearance();
  const saved = (data?.brandColor || DEFAULT_BRAND_COLOR).toLowerCase();
  const [draft, setDraft] = useState(saved);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const custom = useRef<HTMLInputElement>(null);

  useEffect(() => { setDraft(saved); }, [saved]);
  const readable = contrastWithWhite(draft) >= MIN_BRAND_CONTRAST;
  // Live preview (readable colors only); leaving the page without saving goes back to the saved color.
  useEffect(() => { if (readable) applyBrandColor(draft === DEFAULT_BRAND_COLOR ? null : draft); }, [draft, readable]);
  useEffect(() => () => { applyBrandColor(savedRef.current === DEFAULT_BRAND_COLOR ? null : savedRef.current); }, []);

  const save = useMutation({
    mutationFn: () => draft === DEFAULT_BRAND_COLOR ? appearanceService.resetBrandColor() : appearanceService.setBrandColor(draft),
    onSuccess: (appearance: Appearance) => { qc.setQueryData(APPEARANCE_QUERY_KEY, appearance); toast.success('Color guardado para todo el sistema'); },
    onError: (error: unknown) => toast.error(apiErrorMessage(error, 'No se pudo guardar el color')),
  });

  const changed = draft !== saved;
  const isPreset = BRAND_PRESETS.some((preset) => preset.color === draft);
  const presetName = BRAND_PRESETS.find((preset) => preset.color === draft)?.name;

  return (
    <SettingRow icon={Palette} title="Color del sistema" description="Barra, botones, menú y PDF · lo ven todos los usuarios"
      control={
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Color del sistema">
          {BRAND_PRESETS.map((preset) => {
            const active = preset.color === draft;
            return (
              <button key={preset.color} type="button" role="radio" aria-checked={active} aria-label={preset.name} title={preset.name} disabled={isLoading}
                onClick={() => setDraft(preset.color)}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-400 ${active ? 'ring-2 ring-gray-900 ring-offset-2' : ''}`}
                style={{ backgroundColor: preset.color }}>
                {active && <Check size={15} strokeWidth={3} aria-hidden="true" />}
              </button>
            );
          })}
          <label title="Otro color" className={`relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed text-gray-500 hover:border-gray-500 ${!isPreset ? 'ring-2 ring-gray-900 ring-offset-2 border-transparent text-white' : 'border-gray-300'}`}
            style={!isPreset ? { backgroundColor: draft } : undefined}>
            {isPreset ? <Plus size={15} aria-hidden="true" /> : <Check size={15} strokeWidth={3} aria-hidden="true" />}
            <span className="sr-only">Otro color</span>
            <input ref={custom} type="color" value={draft} onChange={(e) => setDraft(e.target.value.toLowerCase())} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
        </div>
      }
      footer={(changed || !readable) && (
        <div className="flex flex-col gap-2 rounded-lg bg-gray-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
          <p className={`text-xs ${readable ? 'text-gray-600' : 'font-medium text-amber-800'}`}>
            {readable
              ? <>Vista previa de <strong>{presetName || draft.toUpperCase()}</strong> en toda la pantalla. Guárdalo para que lo vean todos.</>
              : 'Ese color es muy claro: el texto blanco no se leería en la barra ni en los botones. Elige un tono más oscuro.'}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(saved)}>Descartar</Button>
            <Button type="button" size="sm" onClick={() => save.mutate()} disabled={!readable} loading={save.isPending} loadingText="Guardando…">Guardar color</Button>
          </div>
        </div>
      )}
    />
  );
}

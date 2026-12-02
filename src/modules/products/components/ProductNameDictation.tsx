import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Mic, Square } from 'lucide-react';
import { useSpeechDictation } from '../../../shared/hooks/useSpeechDictation';
import { extractPresentation, productBaseName, productNameWithPresentation } from '../../../shared/utils/productPresentation';
import { commercialDictionaryInfo, matchCommercialNames, productSpeechVocabulary } from '../../../shared/utils/spokenProduct';
import { productService } from '../services/productService';

interface Props { disabled: boolean; nameHint?: string; onApply: (name: string, presentation?: string) => void; onPendingChange: (pending: boolean) => void; }
export function ProductNameDictation({ disabled, nameHint = '', onApply, onPendingChange }: Props) {
  const [open, setOpen] = useState(false), [recognized, setRecognized] = useState('');
  const [heard, setHeard] = useState('');
  const catalog = useQuery({ queryKey: ['products', 'speech-catalog'], queryFn: () => productService.getCatalogSnapshot(), enabled: open && !disabled, staleTime: 300000, retry: false });
  const products = catalog.data?.data || [];
  const vocabulary = useMemo(() => productSpeechVocabulary(products, nameHint), [catalog.data, nameHint]);
  const speech = useSpeechDictation(text => {
    setHeard(previous => [previous, text].filter(Boolean).join(' '));
    setRecognized(previous => [previous, text].filter(Boolean).join(' '));
  }, vocabulary);
  const name = recognized.split(/\b(?:stock|cantidad|precio|cuesta|valor de venta)\b/i)[0].trim().replace(/[,;:]\s*$/, '');
  const presentation = extractPresentation(name)?.label;
  const suggestions = useMemo(() => matchCommercialNames(name, products).filter(match => productBaseName(match.name) !== productBaseName(name)), [name, catalog.data]);
  const pending = speech.active || !!recognized.trim();
  useEffect(() => { onPendingChange(pending); }, [pending, onPendingChange]);
  useEffect(() => () => onPendingChange(false), [onPendingChange]);
  useEffect(() => { if (disabled) speech.cancel(); }, [disabled]);
  const discard = () => { speech.cancel(); setRecognized(''); setHeard(''); setOpen(false); };
  return <div className="space-y-3">
    <button type="button" disabled={disabled} onClick={() => { if (open) discard(); else setOpen(true); }} className="flex items-center gap-2 text-sm font-semibold text-primary-700 disabled:opacity-40"><Mic size={16} />{open ? 'Descartar nombre dictado' : 'Dictar nombre y presentación'}</button>
    {open && <div className="space-y-3 rounded-xl border border-primary-200 bg-primary-50 p-3">
      <p className="text-sm text-gray-800">Di, por ejemplo, «Revive XL de un litro». Revisa el nombre antes de usarlo. También reconoce «Curtine litro», «Curtine de litro» y «Curtine por litro». Los precios y el stock se completan en sus campos.</p>
      <p className="text-xs text-primary-800">Diccionario comercial: {commercialDictionaryInfo.count} referencias guardadas para ayudarte con los nombres.</p>
      {speech.active ? <button type="button" onClick={speech.stop} className="flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white"><Square size={15} />Terminar nombre dictado</button> : <button type="button" disabled={disabled || !speech.supported} onClick={speech.start} className="flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"><Mic size={15} />Iniciar micrófono para nombre</button>}
      {!speech.supported && <p className="text-xs text-gray-600">El dictado no está disponible en este navegador. Puedes escribir el nombre para revisarlo.</p>}
      {speech.active && <p role="status" className="text-sm text-red-700">Escuchando… {speech.interim}</p>}
      {heard && <p className="text-xs text-gray-600">El navegador escuchó: {heard}</p>}
      <label className="block text-sm font-medium text-gray-800">Nombre para revisar<input aria-label="Nombre dictado del nuevo producto" spellCheck={false} autoCorrect="off" autoCapitalize="off" maxLength={200} value={recognized} disabled={disabled || speech.active} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => setRecognized(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" /></label>
      {suggestions.length > 0 && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
        <p className="text-sm font-semibold text-amber-950">¿Quisiste decir alguna de estas marcas?</p>
        <p className="text-xs text-amber-900">Corrige solo el nombre. {presentation ? `Se conserva la presentación dictada: ${presentation}.` : 'La presentación se completará en el formulario.'}</p>
        {suggestions.map(match => <button key={match.name} type="button" disabled={disabled || speech.active} aria-label={`Usar nombre de ${match.label}`} onClick={() => {
          setRecognized(productNameWithPresentation(match.name, presentation || ''));
        }} className="block w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-sm font-semibold text-gray-900 disabled:opacity-40">{match.name}<span className="block text-xs font-normal text-gray-600">{match.source === 'catalog' ? 'En Agromax' : 'Referencia del diccionario'}: {match.label}</span><span className="block text-xs font-normal text-gray-600">Usar este nombre comercial</span></button>)}
      </div>}
      {catalog.isError && <p className="text-xs text-amber-800">No se pudo consultar el catálogo de marcas. Revisa el nombre escrito. <button type="button" onClick={() => catalog.refetch()} className="underline">Reintentar</button></p>}
      {name && <p className="text-sm text-gray-800">Nombre: <strong>{name}</strong><span className="mt-1 block">Presentación detectada: <strong>{presentation || 'Por confirmar en el formulario'}</strong></span></p>}
      {name.length > 200 && <p className="text-sm text-red-700">Acorta el nombre a 200 caracteres antes de usarlo.</p>}
      {speech.error && <p role="alert" className="text-sm text-red-700">{speech.error}</p>}
      <button type="button" disabled={disabled || speech.active || !name || name.length > 200} onClick={() => { onApply(name, presentation); setRecognized(''); setHeard(''); setOpen(false); }} className="rounded-lg border border-primary-300 bg-white px-3 py-2 text-sm font-semibold text-primary-800 disabled:opacity-40">Usar nombre revisado</button>
      <p className="text-xs text-gray-600">Este paso completa el formulario. El producto se guarda con los botones de abajo. El navegador puede necesitar internet para reconocer la voz.</p>
    </div>}
  </div>;
}

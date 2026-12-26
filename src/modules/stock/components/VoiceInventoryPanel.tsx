import { SelectField } from '../../../shared/components/SelectField';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Square, Volume2, X } from 'lucide-react';
import type { Product } from '../../../shared/types';
import { extractPresentation, productBaseName, productNameWithPresentation, productPresentation } from '../../../shared/utils/productPresentation';
import { commercialDictionaryInfo, matchCommercialNames, productSpeechVocabulary } from '../../../shared/utils/spokenProduct';
import { useInventorySpeech } from '../hooks/useInventorySpeech';
import { adjustmentPreview, type StockAdjustmentRow } from '../utils/stockAdjustment';
import { matchInventoryProduct, parseInventorySpeech, suggestedInventoryProduct, voiceProductIdentity } from '../utils/voiceInventory';

const EXAMPLE = 'Revive XL de un litro, stock diez';
interface Proposal {
  id: number; text: string; query: string; quantity: string; warning?: string;
  productId: string; confirmedIdentity: string; replace: boolean;
}
interface Props {
  products: Product[]; existingRows: StockAdjustmentRow[]; disabled: boolean;
  onApply: (rows: { productId: string; quantity: string }[]) => void;
  onPendingChange: (pending: boolean) => void;
}
const field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:bg-gray-100';

export function VoiceInventoryPanel({ products, existingRows, disabled, onApply, onPendingChange }: Props) {
  const [transcript, setTranscript] = useState('');
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const sequence = useRef(0), example = useRef<SpeechSynthesisUtterance | null>(null);
  const vocabulary = useMemo(() => productSpeechVocabulary(products), [products]);
  const speech = useInventorySpeech(text => {
    setTranscript(previous => [previous, text].filter(Boolean).join('\n'));
    setProposals([]); setError('');
  }, vocabulary);
  const pending = !!transcript.trim() || proposals.length > 0 || speech.active;
  useEffect(() => { onPendingChange(pending); }, [pending, onPendingChange]);
  useEffect(() => () => onPendingChange(false), [onPendingChange]);
  useEffect(() => { if (disabled) speech.cancel(); }, [disabled]);
  useEffect(() => () => {
    if (example.current) {
      example.current.onend = null; example.current.onerror = null;
      window.speechSynthesis?.cancel(); example.current = null;
    }
  }, []);

  const listenExample = () => {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      setError(`Este navegador no puede reproducir el ejemplo. Puedes leerlo: «${EXAMPLE}».`); return;
    }
    setError('');
    const utterance = new SpeechSynthesisUtterance(EXAMPLE);
    utterance.lang = 'es-PE'; utterance.rate = .9;
    const voice = window.speechSynthesis.getVoices().find(item => item.lang.startsWith('es'));
    if (voice) utterance.voice = voice;
    utterance.onend = () => { setPlaying(false); example.current = null; };
    utterance.onerror = () => { setPlaying(false); example.current = null; setError('No se pudo reproducir el ejemplo. La frase también aparece escrita.'); };
    example.current = utterance; setPlaying(true);
    try { window.speechSynthesis.speak(utterance); }
    catch { example.current = null; setPlaying(false); setError('No se pudo reproducir el ejemplo. La frase también aparece escrita.'); }
  };
  const analyze = () => {
    const lines = parseInventorySpeech(transcript);
    if (!lines.length || lines.length > 100) { setError('Revisa entre 1 y 100 frases por vez.'); return; }
    setError('');
    setProposals(lines.map(line => ({ ...line, id: ++sequence.current, productId: suggestedInventoryProduct(matchInventoryProduct(line.query, products)), confirmedIdentity: '', replace: false })));
  };
  const change = (id: number, patch: Partial<Proposal>) => {
    setProposals(previous => previous.map(row => row.id === id ? { ...row, ...patch } : row)); setError('');
  };
  const apply = () => {
    if (disabled || speech.active) return;
    const selected = new Set<string>();
    for (const row of proposals) {
      const product = products.find(item => item.id === row.productId && item.isActive && !item.catalogImport?.deduplication?.inventoryConsolidated);
      if (!product || row.confirmedIdentity !== voiceProductIdentity(product)) { setError('Selecciona el producto y confirma su nombre y presentación en cada fila.'); return; }
      if (!adjustmentPreview({ type: 'SET', quantity: row.quantity, expectedQuantity: 0 })?.valid) { setError(`Revisa la cantidad de ${product.name}. Se permite cero y hasta 6 decimales.`); return; }
      if (selected.has(product.id)) { setError(`${product.name} aparece más de una vez. Deja una sola fila con el stock físico final; las cantidades no se suman.`); return; }
      selected.add(product.id);
      const previous = existingRows.find(item => item.productId === product.id);
      if (previous && Number(previous.quantity) !== Number(row.quantity) && !row.replace) { setError(`Confirma si deseas reemplazar el conteo anterior de ${product.name}.`); return; }
    }
    if (!proposals.length) return;
    onApply(proposals.map(row => ({ productId: row.productId, quantity: row.quantity })));
    setTranscript(''); setProposals([]); setError('');
  };

  return <section aria-label="Inventario por voz" className="space-y-4 rounded-xl border border-primary-200 bg-primary-50/40 p-4">
    <div>
      <h3 className="font-semibold text-gray-900">Dicta y revisa el producto</h3>
      <p className="mt-1 text-sm text-gray-700">Di el nombre, la presentación y el stock físico final. Puedes decir «de litro», «por litro» o «litro»; también reconoce kilos, gramos, mililitros y cc. Revisa la coincidencia antes de agregarla al conteo.</p>
      <p className="mt-2 text-sm font-medium text-gray-900">Ejemplo: «{EXAMPLE}».</p>
      <p className="mt-1 text-xs text-primary-800">Diccionario comercial: {commercialDictionaryInfo.count} referencias para revisar nombres. El conteo usa productos registrados en Agromax.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={disabled || speech.active || playing} onClick={listenExample} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium disabled:opacity-40"><Volume2 size={16} />{playing ? 'Reproduciendo ejemplo...' : 'Escuchar ejemplo'}</button>
      {speech.active ? <button type="button" onClick={speech.stop} className="flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white"><Square size={16} />Terminar dictado</button> : <button type="button" disabled={disabled || !speech.supported || playing} onClick={speech.start} className="flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"><Mic size={16} />Iniciar dictado</button>}
    </div>
    <p className="text-xs text-gray-600">{speech.supported ? 'El navegador procesa el dictado y puede necesitar internet. También puedes escribir.' : 'Este navegador no tiene dictado disponible. Puedes escribir las mismas frases para buscar coincidencias.'}</p>
    {speech.active && <p role="status" className="text-sm font-medium text-red-700">Escuchando… {speech.interim}</p>}
    <label className="block text-sm font-medium text-gray-800">Texto escuchado o escrito<textarea aria-label="Texto del inventario por voz" spellCheck={false} autoCorrect="off" autoCapitalize="off" rows={3} maxLength={10000} value={transcript} disabled={disabled || speech.active} placeholder="Revive XL de un litro, stock diez" className={`${field} mt-1`} onKeyDown={event => event.stopPropagation()} onChange={event => { setTranscript(event.target.value); setProposals([]); setError(''); }} /></label>
    <button type="button" disabled={disabled || speech.active || !transcript.trim()} onClick={analyze} className="rounded-lg border border-primary-300 bg-white px-3 py-2 text-sm font-semibold text-primary-800 disabled:opacity-40">Buscar coincidencias</button>
    <div className="space-y-3">
      {proposals.map((row, index) => {
        const matches = matchInventoryProduct(row.query, products);
        const names = matchCommercialNames(row.query, products).filter(match => productBaseName(match.name) !== productBaseName(row.query));
        const otherSizes = matches.length ? [] : matchInventoryProduct(productBaseName(row.query), products).slice(0, 3);
        const product = products.find(item => item.id === row.productId);
        const previous = existingRows.find(item => item.productId === row.productId);
        const replace = !!previous && Number(previous.quantity) !== Number(row.quantity);
        const confirmed = !!product && row.confirmedIdentity === voiceProductIdentity(product);
        return <div key={row.id} className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
          <div className="flex items-start justify-between gap-2"><p className="break-words text-xs text-gray-600">Escuchado: {row.text}</p><button type="button" disabled={disabled} aria-label={`Quitar frase ${index + 1}`} onClick={() => setProposals(current => current.filter(item => item.id !== row.id))}><X size={16} /></button></div>
          {row.warning && <p className="text-xs text-amber-800">{row.warning}</p>}
          <label className="block text-sm font-medium text-gray-800">Nombre para buscar<input aria-label={`Nombre para buscar ${index + 1}`} spellCheck={false} autoCorrect="off" autoCapitalize="off" maxLength={200} className={`${field} mt-1`} value={row.query} disabled={disabled} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => change(row.id, { query: event.target.value, productId: '', confirmedIdentity: '', replace: false })} /></label>
          {names.length > 0 && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-950">Revisa el nombre comercial</p>
            <p className="text-xs text-amber-900">Al usar una sugerencia se conservan la presentación dictada y la cantidad. Después selecciona la ficha de Agromax.</p>
            {names.map(match => <button key={match.name} type="button" disabled={disabled} aria-label={`Usar sugerencia ${match.label} en frase ${index + 1}`} onClick={() => change(row.id, { query: productNameWithPresentation(match.name, extractPresentation(row.query)?.label || ''), productId: '', confirmedIdentity: '', replace: false })} className="block w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-sm font-semibold text-gray-900 disabled:opacity-40">{match.name}<span className="block text-xs font-normal text-gray-600">{match.source === 'catalog' ? 'En Agromax' : 'Referencia del diccionario'}: {match.label}</span></button>)}
          </div>}
          <label className="block text-sm font-medium text-gray-800">Producto del catálogo<SelectField aria-label={`Producto reconocido ${index + 1}`} className={`${field} mt-1`} value={row.productId} disabled={disabled} onChange={event => change(row.id, { productId: event.target.value, confirmedIdentity: '', replace: false })}><option value="">Seleccionar coincidencia...</option>{matches.map(match => <option key={match.product.id} value={match.product.id}>{match.product.name} · {match.presentation}</option>)}</SelectField></label>
          {!matches.length && <p className="text-sm text-amber-800">No hay coincidencias claras. Corrige el nombre o la presentación. No se creará otro producto automáticamente.</p>}
          {!!otherSizes.length && <p className="text-sm text-amber-900">Nombres parecidos con otra presentación: {otherSizes.map(match => match.product.name).join('; ')}. Revisa si dictaste litro, kilo u otro tamaño.</p>}
          {product && <p className="text-sm font-semibold text-gray-900">Presentación: {productPresentation(product)?.label || 'Por confirmar'} · Unidad de venta: {product.unit}</p>}
          <label className="block text-sm font-medium text-gray-800">Stock físico final<input aria-label={`Cantidad reconocida ${index + 1}`} type="number" inputMode="decimal" min={0} max={1e12} step="0.000001" className={`${field} mt-1`} value={row.quantity} disabled={disabled} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => change(row.id, { quantity: event.target.value, replace: false })} /></label>
          <label className="flex items-start gap-2 text-sm font-medium text-gray-800"><input aria-label={`Confirmar nombre y presentación ${index + 1}`} type="checkbox" checked={confirmed} disabled={disabled || !product} onChange={event => change(row.id, { confirmedIdentity: event.target.checked && product ? voiceProductIdentity(product) : '' })} className="mt-1" />Confirmo que el nombre y la presentación son correctos</label>
          {replace && <label className="flex items-start gap-2 text-sm text-amber-900"><input aria-label={`Reemplazar conteo anterior ${index + 1}`} type="checkbox" checked={row.replace} disabled={disabled} onChange={event => change(row.id, { replace: event.target.checked })} className="mt-1" />Reemplazar el conteo anterior de {previous!.quantity} por {row.quantity || 'la nueva cantidad'}.</label>}
        </div>;
      })}
    </div>
    {(error || speech.error) && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error || speech.error}</p>}
    {proposals.length > 0 && <button type="button" disabled={disabled || speech.active} onClick={apply} className="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">Agregar al conteo</button>}
    {pending && <p className="text-xs font-medium text-gray-700">Agrega las filas revisadas o descarta el dictado antes de guardar. El stock se actualizará al pulsar «Guardar conteo».</p>}
  </section>;
}

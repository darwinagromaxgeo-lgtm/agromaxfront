import { parseSpanishNumber } from '../../../shared/utils/spanishNumber';
import { normalizeProductText } from '../../../shared/utils/productPresentation';

export function spokenQuantity(value: string): number | null {
  return parseSpanishNumber(normalizeProductText(value).replace(/\s*(?:unidad(?:es)?|und|uds?|frascos?|botellas?|bolsas?|sacos?|sobres?|bidon(?:es)?|baldes?|cajas?|paquetes?|par(?:es)?)\s*$/, '').trim());
}

export interface SpokenInventoryLine { text: string; query: string; quantity: string; warning?: string; }
export function parseInventorySpeech(transcript: string): SpokenInventoryLine[] {
  const fragments = transcript.split(/\r?\n|;|\.(?=\s|$)|\bsiguiente producto\b/i).map(value => value.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const fragment of fragments) {
    if (/^(?:stock|cantidad|conteo)\b/i.test(fragment) && lines.length && !/\b(?:stock|cantidad|conteo)\b/i.test(lines[lines.length - 1])) lines[lines.length - 1] += ', ' + fragment;
    else lines.push(fragment);
  }
  return lines.map(text => {
    const cleaned = normalizeProductText(text), price = cleaned.search(/\b(?:precio|cuesta|valor de venta)\b/);
    const content = price >= 0 ? cleaned.slice(0, price).trim().replace(/[,;]\s*$/, '') : cleaned;
    const count = content.match(/\b(?:stock(?:\s+(?:final|fisico|actual))?|cantidad(?:\s+final)?|conteo(?:\s+final)?)\b\s*(?::|=|es|de)?\s*(.+)$/);
    let query = content, quantity: number | null = null;
    if (count) { query = content.slice(0, count.index).replace(/[,;:]\s*$/, '').trim(); quantity = spokenQuantity(count[1]); }
    else {
      const prefix = content.match(/^(?:tengo|hay|quedan)\s+(.+)$/);
      if (prefix) {
        const words = prefix[1].split(/\s+/);
        for (let i = Math.min(words.length - 1, 9); i >= 1; i--) {
          const possible = spokenQuantity(words.slice(0, i).join(' '));
          if (possible !== null) { quantity = possible; query = words.slice(i).join(' ').replace(/^(?:unidad(?:es)?|und|uds?|frascos?|botellas?|bolsas?|sacos?|sobres?|bidon(?:es)?|baldes?|cajas?|paquetes?)\s+/, '').replace(/^(?:de|del)\s+/, ''); break; }
        }
      }
    }
    const warning = price >= 0 ? 'Se mencionó un precio. Este conteo solo registra cantidades.' : quantity === null ? 'Indica la cantidad con «stock diez» o escríbela abajo.' : undefined;
    return { text, query, quantity: quantity === null ? '' : String(quantity), warning };
  });
}

export { matchSpokenProduct as matchInventoryProduct, spokenProductIdentity as voiceProductIdentity, suggestedSpokenProduct as suggestedInventoryProduct } from '../../../shared/utils/spokenProduct';

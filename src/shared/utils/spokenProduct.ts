import type { Product } from '../types';
import { commercialProductDictionary } from '../data/commercialProductDictionary';
import { extractPresentation, normalizeProductText, productBaseName, productPresentation } from './productPresentation';

export const commercialDictionaryInfo = { ...commercialProductDictionary.source, count: commercialProductDictionary.entries.length };

// Keep the commercial spelling where possible, stripping only a known presentation.
export function commercialProductName(value: string) {
  const title = value.split(/\s+[—–]\s+/)[0].trim();
  return extractPresentation(title) ? productBaseName(title).toLocaleUpperCase('es-PE') : title;
}

const dictionaryNames = commercialProductDictionary.entries.map(entry => ({
  name: commercialProductName(entry.name), base: productBaseName(entry.name), label: entry.name,
})).filter(entry => entry.base.length >= 3);

function similarity(a: string, b: string) {
  if (a === b) return 1;
  const left = a.split(' '), right = b.split(' ');
  const overlap = left.filter(word => right.includes(word)).length;
  const tokenScore = 2 * overlap / (left.length + right.length);
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); previous = next; }
  const literal = .35 * tokenScore + .65 * (1 - previous[b.length] / Math.max(a.length, b.length, 1));
  const sounds = (value: string) => value.replace(/ch/g, 'x').replace(/qu|[ck]/g, 'k').replace(/[bv]/g, 'b').replace(/[sz]/g, 's').replace(/h/g, '').replace(/ll/g, 'y').replace(/[aeiou]/g, '');
  const querySounds = left.map(sounds), nameSounds = right.map(sounds);
  const phonetic = querySounds.every(word => word.length >= 3 && nameSounds.includes(word));
  // Phonetic candidates always stay below the automatic suggestion threshold.
  return Math.max(literal, phonetic ? .72 + .08 * left.length / Math.max(left.length, right.length) : 0);
}
export interface VoiceProductMatch { product: Product; score: number; presentation: string; }
export function matchSpokenProduct(query: string, products: Product[]): VoiceProductMatch[] {
  const base = productBaseName(query), presentation = extractPresentation(query);
  if (!base || base.length > 200) return [];
  return products.filter(product => product.isActive && !product.catalogImport?.deduplication?.inventoryConsolidated).flatMap(product => {
    const size = productPresentation(product);
    if (presentation && size && size.key !== presentation.key) return [];
    const names = [product.name, ...(product.catalogImport?.previousNames || [])].map(productBaseName).filter(Boolean);
    if (base.split(' ').includes('xl') && !names.some(name => name.split(' ').includes('xl'))) return [];
    const score = Math.max(...names.map(name => similarity(base, name)));
    return score >= .45 ? [{ product, score, presentation: size?.label || 'Presentación por confirmar' }] : [];
  }).sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, 'es')).slice(0, 8);
}
export const spokenProductIdentity = (product: Product) => `${product.id}|${product.name}|${productPresentation(product)?.key || ''}`;
export function suggestedSpokenProduct(matches: VoiceProductMatch[]) {
  return matches[0]?.score >= .95 && (!matches[1] || matches[0].score - matches[1].score > .08) ? matches[0].product.id : '';
}

export interface CommercialNameMatch {
  name: string;
  label: string;
  source: 'catalog' | 'dictionary';
  score: number;
}

/** Commercial spelling suggestions only; these never carry selectable Product ids. */
export function matchCommercialNames(query: string, products: Product[]): CommercialNameMatch[] {
  const base = productBaseName(query);
  if (base.length < 3 || base.length > 200) return [];
  const matches = new Map<string, CommercialNameMatch>();
  const add = (name: string, label: string, source: CommercialNameMatch['source'], candidate = productBaseName(name)) => {
    if (!candidate || base.split(' ').includes('xl') && !candidate.split(' ').includes('xl')) return;
    const score = similarity(base, candidate);
    if (score < .45) return;
    const previous = matches.get(candidate);
    if (!previous || source === 'catalog' && previous.source !== 'catalog') matches.set(candidate, { name, label, source, score });
  };
  for (const product of products) {
    if (product.isActive && !product.catalogImport?.deduplication?.inventoryConsolidated) add(commercialProductName(product.name), product.name, 'catalog');
  }
  for (const entry of dictionaryNames) add(entry.name, entry.label, 'dictionary', entry.base);
  return [...matches.values()].sort((a, b) => b.score - a.score || Number(b.source === 'catalog') - Number(a.source === 'catalog') || a.name.localeCompare(b.name, 'es')).slice(0, 4);
}

export function productSpeechVocabulary(products: Product[], extra = '') {
  const phrases = new Map<string, string>();
  const add = (phrase: string) => {
    const clean = phrase.trim().replace(/\s+/g, ' ');
    if (clean && clean.length <= 100 && !phrases.has(normalizeProductText(clean))) phrases.set(normalizeProductText(clean), clean);
  };
  if (extra.trim()) { add(extra); add(productBaseName(extra)); }
  for (const product of products) {
    if (!product.isActive || product.catalogImport?.deduplication?.inventoryConsolidated) continue;
    const base = productBaseName(product.name);
    add(base);
    const first = base.split(' ')[0];
    if (first.length >= 4 && !['semilla', 'semillas', 'abono', 'fertilizante'].includes(first)) add(first);
  }
  // The saved dictionary also works when Agromax's catalog cannot be loaded.
  for (const entry of dictionaryNames) add(entry.base);
  return [...phrases.values()].slice(0, 1000);
}

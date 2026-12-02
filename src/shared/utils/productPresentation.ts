import type { Product } from '../types';
import { parseSpanishNumber, SPANISH_NUMBER_WORDS } from './spanishNumber';

export const PRESENTATION_OPTIONS = [
  'Unidad', 'Par', 'Docena', 'Frasco', 'Botella', 'Bolsa', 'Saco', 'Sobre', 'Bidón', 'Balde', 'Caja', 'Paquete', 'Rollo',
  '25 ml', '50 ml', '100 ml', '200 ml', '250 ml', '500 ml', '750 ml', '900 ml',
  '1 L', '1.5 L', '2 L', '3.8 L', '4 L', '5 L', '10 L', '20 L', '25 L', '200 L', '1 galón',
  '5 g', '10 g', '20 g', '25 g', '50 g', '100 g', '200 g', '250 g', '500 g', '750 g',
  '1 kg', '2 kg', '5 kg', '10 kg', '20 kg', '25 kg', '40 kg', '50 kg', '1 t',
  '1 m', 'Saco de 25 kg', 'Saco de 50 kg', 'Caja de 6 unidades', 'Caja de 12 unidades', 'Caja de 24 unidades',
];
export const normalizeProductText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
export interface PresentationInfo { key: string; label: string; source: string; }
const measures = [
  { aliases: 'mililitros?|ml|cc|centimetros? cubicos?|cm3', bare: 'mililitro|ml|cc', unit: 'ml', kind: 'volume', factor: 1, label: 'ml' },
  { aliases: 'litros?|lts?|l', bare: 'litro|lt|l', unit: 'l', kind: 'volume', factor: 1000, label: 'L' },
  { aliases: 'miligramos?|mgs?', bare: 'miligramo|mg', unit: 'mg', kind: 'mass', factor: .001, label: 'mg' },
  { aliases: 'kilogramos?|kilogr?|kilos?|kgs?', bare: 'kilogramo|kilo|kg', unit: 'kg', kind: 'mass', factor: 1000, label: 'kg' },
  { aliases: 'gramos?|grs?|g', bare: 'gramo|gr|g', unit: 'g', kind: 'mass', factor: 1, label: 'g' },
  { aliases: 'toneladas?|tm|t', bare: 'tonelada', unit: 't', kind: 'mass', factor: 1e6, label: 't' },
  // Keep a marketed gallon separate: its capacity is not necessarily 3.8 L or 4 L.
  { aliases: 'galones|galon|gln|gal', bare: 'galon|gln|gal', unit: 'galon', kind: 'gallon', factor: 1, label: 'galón' },
  { aliases: 'milimetros?|mm', bare: 'milimetro', unit: 'mm', kind: 'length', factor: 1, label: 'mm' },
  { aliases: 'centimetros?|cm', bare: 'centimetro', unit: 'cm', kind: 'length', factor: 10, label: 'cm' },
  { aliases: 'metros?|m', bare: 'metro', unit: 'm', kind: 'length', factor: 1000, label: 'm' },
];
const allUnits = measures.map(item => item.aliases).join('|');
const canonicalUnits = measures.map(item => item.unit).join('|');
const numberWords = SPANISH_NUMBER_WORDS.join('|');
const numberPhrase = `(?:${numberWords})(?:\\s+(?:${numberWords}|y|coma|punto|\\d+)){0,8}`;
const measurementPattern = () => new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${canonicalUnits})\\b`, 'g');
const packPattern = () => new RegExp(`\\b(?:caja|pack|paquete)\\s*(?:x|de)?\\s*(\\d+|${numberPhrase})\\b`);
const containers: Record<string, string> = { unidad: 'Unidad', unidades: 'Unidad', und: 'Unidad', ud: 'Unidad', uds: 'Unidad', par: 'Par', pares: 'Par', docena: 'Docena', frasco: 'Frasco', frascos: 'Frasco', botella: 'Botella', botellas: 'Botella', bolsa: 'Bolsa', bolsas: 'Bolsa', saco: 'Saco', sacos: 'Saco', sobre: 'Sobre', sobres: 'Sobre', bidon: 'Bidón', bidones: 'Bidón', balde: 'Balde', baldes: 'Balde', caja: 'Caja', cajas: 'Caja', paquete: 'Paquete', paquetes: 'Paquete', rollo: 'Rollo', rollos: 'Rollo' };

function presentationText(value: string) {
  let text = normalizeProductText(value).replace(/\bequis\s+(?:ele|l)\b/g, 'xl').replace(/cm³/g, 'cm3').replace(/\bx(lt|lts|kg|kgs|ml|gr|g)\b/g, 'x $1');
  // A rate needs a numeric numerator so model names such as "Ergofix M" keep their letters.
  text = text.replace(new RegExp(`\\b(\\d+(?:[.,]\\d+)?\\s*)(${allUnits})\\s+por\\s+(${allUnits})\\b`, 'g'), '$1$2/$3');
  for (const [fraction, amount] of [['(?:tres cuartos|3\\s*/\\s*4)', .75], ['(?:(?:un )?cuarto|1\\s*/\\s*4)', .25], ['(?:medio|media|1\\s*/\\s*2)', .5]] as const) {
    text = text.replace(new RegExp(`\\b${fraction}\\s*(?:de\\s+)?(${allUnits})\\b`, 'g'), `${amount} $1`);
  }
  text = text.replace(new RegExp(`\\b(${numberPhrase})\\s+(${allUnits})\\b`, 'g'), (match, words: string, unit: string) => {
    const quantity = parseSpanishNumber(words); return quantity === null ? match : `${quantity} ${unit}`;
  });
  text = text.replace(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${allUnits})\\s+y\\s+(?:medio|media)\\b`, 'g'), (_, value: string, unit: string) => `${Number(value.replace(',', '.')) + .5} ${unit}`);
  const bareUnits = measures.map(item => item.bare).join('|');
  text = text.replace(new RegExp(`\\b(${bareUnits})\\b`, 'g'), (match: string, _unit: string, index: number) => {
    const before = text.slice(0, index).trimEnd();
    const last = before.match(/([a-z]+)$/)?.[1];
    if (/[\d/]$/.test(before) || last && SPANISH_NUMBER_WORDS.includes(last)) return match;
    return `1 ${match}`;
  });
  for (const measure of measures) text = text.replace(new RegExp(`(^|[^a-z])(?:${measure.aliases})\\b`, 'g'), `$1${measure.unit}`);
  return text.replace(new RegExp(`\\b(\\d+(?:[.,]\\d+)?\\s*)(${canonicalUnits})\\s+por\\s+(\\d+(?:[.,]\\d+)?\\s*)?(${canonicalUnits})\\b`, 'g'), '$1$2/$3$4');
}
const isRate = (text: string, index: number, length: number) => /^\s*\//.test(text.slice(index + length)) || /\/\s*$/.test(text.slice(0, index));

export function extractPresentation(value: string): PresentationInfo | null {
  const text = presentationText(value), packMatch = text.match(packPattern());
  const pack = packMatch ? parseSpanishNumber(packMatch[1]) : null;
  const packCount = pack !== null && pack > 0 && Number.isInteger(pack) ? pack : null;
  for (const match of text.matchAll(measurementPattern())) {
    if (isRate(text, match.index!, match[0].length)) continue;
    const quantity = Number(match[1].replace(',', '.')); if (!(quantity > 0)) continue;
    const measure = measures.find(item => item.unit === match[2])!;
    const amount = Math.round(quantity * measure.factor * 1e6) / 1e6;
    if (!(amount > 0) || !Number.isFinite(amount)) continue;
    const label = quantity < 1 && ['l', 'kg'].includes(measure.unit) ? `${Math.round(quantity * 1000 * 1e6) / 1e6} ${measure.unit === 'l' ? 'ml' : 'g'}` : `${quantity} ${measure.label}`;
    return { key: `${packCount ? `pack:${packCount}|` : ''}${measure.kind}:${amount}`, label: packCount ? `Caja de ${packCount} × ${label}` : label, source: match[0] };
  }
  if (packCount) return { key: `pack:${packCount}`, label: `Caja de ${packCount} unidades`, source: packMatch![0] };
  const container = Object.prototype.hasOwnProperty.call(containers, text) ? containers[text] : undefined;
  return container ? { key: 'text:' + normalizeProductText(container), label: container, source: text } : null;
}

export function productPresentation(product: Pick<Product, 'name' | 'presentation' | 'catalogImport'>): PresentationInfo | null {
  const explicit = product.presentation?.trim();
  if (explicit) return extractPresentation(explicit) || { key: 'custom:' + normalizeProductText(explicit), label: explicit, source: explicit };
  return extractPresentation(product.name) || extractPresentation(product.catalogImport?.presentation || '');
}

export function productNameWithPresentation(name: string, presentation: string) {
  const clean = name.trim().replace(/\s+/g, ' '), size = presentation.trim();
  if (!size) return clean;
  const named = extractPresentation(clean), selected = extractPresentation(size);
  if (named && selected && named.key === selected.key) return clean;
  if (normalizeProductText(clean).endsWith(normalizeProductText(size))) return clean;
  return `${clean} — ${size}`;
}

export function productBaseName(value: string) {
  const text = presentationText(value);
  return text.replace(measurementPattern(), (match: string, _quantity: string, _unit: string, index: number) => isRate(text, index, match.length) ? match : ' ')
    .replace(packPattern(), ' ')
    .replace(/\b(?:de|del|por|x|presentacion|frascos?|botellas?|bolsas?|sacos?|sobres?|bidon(?:es)?|baldes?|unidad(?:es)?|und|uds?|cajas?|pack|paquetes?|rollos?)\b/g, ' ')
    .replace(/\bhydrasol\b/g, 'hidrasol').replace(/\bhidrasol\s+detergente\b/g, 'hidrasol').replace(/\btrionutri\b/g, 'trihonutri').replace(/\benzipron\b/g, 'enziprom')
    .replace(/\bequis\s+(?:ele|l)\b/g, 'xl').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

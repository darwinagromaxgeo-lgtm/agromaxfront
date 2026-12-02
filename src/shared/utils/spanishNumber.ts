const small: Record<string, number> = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const hundreds: Record<string, number> = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
function underThousand(words: string[]): number | null {
  if (!words.length) return 0;
  if (Object.prototype.hasOwnProperty.call(hundreds, words[0])) { const rest = underThousand(words.slice(1)); return rest !== null && rest < 100 ? hundreds[words[0]] + rest : null; }
  if (words.length === 1) return Object.prototype.hasOwnProperty.call(small, words[0]) ? small[words[0]] : (/^\d+$/.test(words[0]) ? Number(words[0]) : null);
  const tens = small[words[0]], units = small[words[words.length - 1]];
  if (tens >= 30 && tens % 10 === 0 && units > 0 && units < 10 && (words.length === 2 || words.length === 3 && words[1] === 'y')) return tens + units;
  return null;
}
function integerWords(words: string[]): number | null {
  for (const [scale, multiplier] of [['millon', 1e6], ['millones', 1e6], ['mil', 1000]] as const) {
    const index = words.indexOf(scale);
    if (index < 0) continue;
    if (words.lastIndexOf(scale) !== index) return null;
    const before = index === 0 ? 1 : underThousand(words.slice(0, index));
    const after = integerWords(words.slice(index + 1));
    return before !== null && before > 0 && before < 1000 && after !== null && after < multiplier ? before * multiplier + after : null;
  }
  return underThousand(words);
}

export function parseSpanishNumber(value: string): number | null {
  const text = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text || /[-+]|\bmenos\b/.test(text)) return null;
  if (/^\d+(?:[.,]\d{1,6})?$/.test(text)) {
    // Three-digit grouping may mean a decimal or thousands: ask for a clearer count.
    if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(text)) return null;
    const number = Number(text.replace(',', '.')); return number <= 1e12 ? number : null;
  }
  const parts = text.split(/\s+(?:coma|punto)\s+/);
  if (parts.length > 2) return null;
  const whole = integerWords(parts[0].split(/\s+/)); if (whole === null || whole > 1e12) return null;
  if (parts.length === 1) return whole;
  const decimalWords = parts[1].split(/\s+/);
  let decimal: string;
  if (decimalWords.every(word => (small[word] ?? 10) < 10)) decimal = decimalWords.map(word => small[word]).join('');
  else { const fraction = underThousand(decimalWords); if (fraction === null) return null; decimal = String(fraction); }
  if (!/^\d{1,6}$/.test(decimal)) return null;
  const result = Number(`${whole}.${decimal}`); return result <= 1e12 ? result : null;
}

export const SPANISH_NUMBER_WORDS = [...Object.keys(small), ...Object.keys(hundreds), 'mil', 'millon', 'millones'];

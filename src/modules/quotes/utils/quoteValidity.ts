const LIMA = 'America/Lima';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Instante en que vence la cotización. Las cotizaciones antiguas guardaban la
 * fecha a medianoche UTC (el día anterior en Lima); se interpretan como fin de
 * ese día en Lima, igual que hace el backend.
 */
export function quoteValidityEnd(validUntil: string | Date): Date {
  const date = new Date(validUntil);
  const legacyMidnight = date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
  return legacyMidnight ? new Date(date.getTime() + 29 * 60 * 60 * 1000 - 1) : date;
}

const limaDayKey = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: LIMA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

/** Día de vencimiento para mostrar (dd/mm/aaaa, hora de Lima). */
export function formatQuoteValidity(validUntil: string | Date): string {
  return quoteValidityEnd(validUntil).toLocaleDateString('es-PE', { timeZone: LIMA });
}

/** Días calendario que faltan (0 = vence hoy, negativo = vencida). */
export function quoteDaysLeft(validUntil: string | Date, now = new Date()): number {
  const end = Date.parse(`${limaDayKey(quoteValidityEnd(validUntil))}T00:00:00Z`);
  const today = Date.parse(`${limaDayKey(now)}T00:00:00Z`);
  return Math.round((end - today) / DAY_MS);
}

export function quoteDaysLeftLabel(days: number): string {
  return days === 0 ? 'vence hoy' : days === 1 ? '1 día' : `${days} días`;
}

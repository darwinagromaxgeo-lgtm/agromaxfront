/**
 * Logos configured per company (RUC). PDFs are built synchronously, so logos are
 * kept here as data URLs; anything missing falls back to the default brand.
 * Pure module (no React, no API) so document builders can import it anywhere.
 */
const byKey = new Map<string, string>();
const listeners = new Set<() => void>();
let revision = 0;
let primary: { id: string; name: string } | null = null;

export interface LogoEntry { id: string; ruc: string; name: string; isActive: boolean; logo?: string }

/** Replaces the known logos; the app shows the first active company that has one. */
export function setCompanyLogos(entries: LogoEntry[]) {
  byKey.clear();
  for (const entry of entries) if (entry.logo) { byKey.set(entry.id, entry.logo); byKey.set(entry.ruc, entry.logo); }
  const main = entries.find(entry => entry.isActive && entry.logo);
  primary = main ? { id: main.id, name: main.name } : null;
  revision += 1;
  listeners.forEach(listener => listener());
}

/** Data URL of the company's logo, looked up by id or RUC. */
export function companyLogo(ref?: { id?: string; ruc?: string }): string | undefined {
  return (ref?.id && byKey.get(ref.id)) || (ref?.ruc && byKey.get(ref.ruc)) || undefined;
}

export function primaryCompanyLogo() {
  return primary ? { name: primary.name, logo: byKey.get(primary.id)! } : null;
}

export function subscribeCompanyLogos(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export const companyLogosRevision = () => revision;

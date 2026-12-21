import { useEffect, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import type { Company } from '../types';
import { companyLogosRevision, setCompanyLogos, subscribeCompanyLogos, type LogoEntry } from './companyLogos';

const cache = new Map<string, { version: string; logo: string }>();

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export function companyLogoUrl(companyId: string, version?: string) {
  const base = String(api.defaults.baseURL || '/api').replace(/\/+$/, '');
  return `${base}/companies/${companyId}/logo${version ? `?v=${encodeURIComponent(version)}` : ''}`;
}

/** Downloads new or changed logos (once per version) and publishes them to the registry. */
export async function syncCompanyLogos(companies: Company[]) {
  const entries: LogoEntry[] = await Promise.all(companies.map(async company => {
    const entry: LogoEntry = { id: company.id, ruc: company.ruc, name: company.name, isActive: company.isActive };
    if (!company.logoUpdatedAt) return entry;
    const cached = cache.get(company.id);
    if (cached?.version === company.logoUpdatedAt) return { ...entry, logo: cached.logo };
    try {
      const response = await fetch(companyLogoUrl(company.id, company.logoUpdatedAt));
      if (!response.ok) return entry;
      const logo = await toDataUrl(await response.blob());
      if (!/^data:image\/(png|jpeg);base64,/.test(logo)) return entry;
      cache.set(company.id, { version: company.logoUpdatedAt, logo });
      return { ...entry, logo };
    } catch { return entry; /* keeps the default brand */ }
  }));
  setCompanyLogos(entries);
}

/** Re-renders when logos change. */
export function useCompanyLogoRevision() {
  return useSyncExternalStore(subscribeCompanyLogos, companyLogosRevision, companyLogosRevision);
}

/** Loads companies once for the whole app so every PDF and preview has its logo ready. */
export function useCompanyLogoSync(enabled: boolean) {
  const companies = useQuery<Company[]>({
    queryKey: ['companies'],
    queryFn: () => api.get('/companies').then(response => response.data.data),
    enabled, staleTime: 5 * 60_000, retry: false,
  });
  useEffect(() => { if (Array.isArray(companies.data)) void syncCompanyLogos(companies.data); }, [companies.data]);
}

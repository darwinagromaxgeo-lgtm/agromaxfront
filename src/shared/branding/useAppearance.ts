import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import { applyBrandColor } from './theme';

export type Appearance = { brandColor: string | null; updatedAt?: string };

export const appearanceService = {
  get: (): Promise<Appearance> => api.get('/settings/appearance').then((r) => r.data.data),
  setBrandColor: (brandColor: string): Promise<Appearance> => api.put('/settings/appearance/brand-color', { brandColor }).then((r) => r.data.data),
  resetBrandColor: (): Promise<Appearance> => api.delete('/settings/appearance/brand-color').then((r) => r.data.data),
};

export const APPEARANCE_QUERY_KEY = ['appearance'] as const;

/** Reads the system color from the server (also on the login screen) and applies it. */
export function useAppearance() {
  return useQuery({ queryKey: APPEARANCE_QUERY_KEY, queryFn: appearanceService.get, staleTime: 10 * 60_000, retry: false });
}

export function useAppearanceSync() {
  const { data } = useAppearance();
  useEffect(() => { if (data) applyBrandColor(data.brandColor); }, [data]);
}

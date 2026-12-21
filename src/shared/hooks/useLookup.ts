import { useMutation } from '@tanstack/react-query';
import { lookupService } from '../services/lookupService';
import toast from 'react-hot-toast';

/** Lookup services answer in English ("not found"); the cashier sees a Spanish message instead. */
function lookupMessage(err: any, notFound: string): string {
  const message = err?.response?.data?.message;
  const text = Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : '';
  if (err?.response?.status === 404 || !text || /not found|no encontrad/i.test(text)) return notFound;
  return /[áéíóúñ]|\b(el|la|de|no)\b/i.test(text) ? text : 'No se pudo consultar el documento. Intenta de nuevo';
}

export function useDniLookup() {
  return useMutation({
    mutationFn: lookupService.searchByDni,
    onError: (err: any) => toast.error(lookupMessage(err, 'DNI no encontrado. Revisa el número o escribe el nombre a mano')),
  });
}

export function useRucLookup() {
  return useMutation({
    mutationFn: lookupService.searchByRuc,
    onError: (err: any) => toast.error(lookupMessage(err, 'RUC no encontrado. Revisa el número')),
  });
}

export function useTipoCambio() {
  return useMutation({
    mutationFn: (date?: string) => lookupService.getTipoCambio(date),
  });
}

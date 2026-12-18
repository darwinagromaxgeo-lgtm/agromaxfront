import { api } from '../../../shared/services/api';

export type DespatchGuideStatus = 'SENDING' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'UNKNOWN' | 'SIMULATED';
export interface DespatchAvailability { ready: boolean; simulation: boolean; series: string; issuerRuc: string; issuerName: string; arrivalAddress: string; arrivalUbigeo?: string; message: string }
export interface DespatchGuide {
  id: string; number: string; status: DespatchGuideStatus; environment: string; purchaseId?: string; supplierName?: string; supplierRuc?: string;
  relatedDocument?: string; transferDate: string; transportMode: string; sunatCode?: string; sunatDescription?: string; issuedAt?: string; createdAt?: string;
  pdfBase64?: string; xmlBase64?: string; cdrBase64?: string;
}
export interface DespatchItem { productId?: string; description: string; unit: string; quantity: number }
export interface DespatchPreparation {
  status: DespatchAvailability;
  purchase: { id: string; supplier: string; supplierRuc: string; document: string; supplierAddress: string };
  items: DespatchItem[]; previous: DespatchGuide[];
}

export const despatchStates: Record<DespatchGuideStatus, { label: string; color: string }> = {
  ACCEPTED: { label: 'Aceptada por SUNAT', color: 'bg-primary-100 text-primary-800' },
  PENDING: { label: 'Pendiente de respuesta', color: 'bg-amber-100 text-amber-800' },
  SENDING: { label: 'Envío sin confirmar', color: 'bg-amber-100 text-amber-800' },
  UNKNOWN: { label: 'Resultado por verificar', color: 'bg-orange-100 text-orange-800' },
  REJECTED: { label: 'Rechazada', color: 'bg-red-100 text-red-700' },
  SIMULATED: { label: 'Simulación', color: 'bg-gray-100 text-gray-700' },
};

export const despatchGuideService = {
  status: (): Promise<DespatchAvailability> => api.get('/despatch-guides/status').then(r => r.data.data),
  list: (page = 1, purchaseId?: string): Promise<{ data: DespatchGuide[]; total: number; page: number; limit: number }> => api.get('/despatch-guides', { params: { page, limit: 20, purchaseId } }).then(r => r.data.data),
  get: (id: string): Promise<DespatchGuide> => api.get(`/despatch-guides/${id}`).then(r => r.data.data),
  prepare: (purchaseId: string): Promise<DespatchPreparation> => api.get(`/despatch-guides/purchase/${purchaseId}`).then(r => r.data.data),
  create: (data: unknown): Promise<DespatchGuide> => api.post('/despatch-guides', data, { timeout: 120_000 }).then(r => r.data.data),
  check: (id: string): Promise<DespatchGuide> => api.post(`/despatch-guides/${id}/check`, undefined, { timeout: 90_000 }).then(r => r.data.data),
  download: (guide: DespatchGuide, format: 'pdf' | 'xml' | 'cdr') => {
    const base64 = format === 'pdf' ? guide.pdfBase64 : format === 'xml' ? guide.xmlBase64 : guide.cdrBase64;
    if (!base64) throw new Error('Archivo no disponible');
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: format === 'pdf' ? 'application/pdf' : format === 'xml' ? 'application/xml' : 'application/zip' }));
    const link = window.document.createElement('a');
    link.href = url; link.download = `guia-${guide.number}${format === 'cdr' ? '-constancia.zip' : `.${format}`}`;
    window.document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

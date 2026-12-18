import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Download, FileText, Plus, RefreshCw, Truck, ClipboardList } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { WriteAccess, useAccountingReadOnly } from '../../../shared/components/WriteAccess';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useUpdateRemisionGuia } from '../../purchases/hooks/usePurchases';
import type { Purchase } from '../../../shared/types';
import { despatchGuideService, despatchStates, type DespatchGuide } from '../services/despatchGuideService';

const errorMessage = (error: any) => { const message = error?.response?.data?.message; return Array.isArray(message) ? message[0] : message || error?.message || 'No se pudo completar la operación'; };
const day = (value?: string) => value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('es-PE', { timeZone: 'America/Lima' }) : '—';
const field = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100';
const small = 'inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';

function documentLabel(purchase: Purchase) {
  const number = purchase.documentSeries && purchase.documentNumber ? `${purchase.documentSeries}-${purchase.documentNumber}` : purchase.documentNumber;
  const type = purchase.documentType === 'FACTURA' ? 'Factura' : purchase.documentType === 'BOLETA' ? 'Boleta' : 'Compra';
  return number ? `${type} ${number}` : type;
}

export function PurchaseGuidesModal({ purchase, onClose }: { purchase: Purchase | null; onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const readOnly = useAccountingReadOnly();
  const canIssue = user?.role === 'ADMIN';
  const updateSupplierGuide = useUpdateRemisionGuia();
  const [form, setForm] = useState({ serie: '', correlativo: '', fecha: '' });
  const [editingSupplierGuide, setEditingSupplierGuide] = useState(false);

  useEffect(() => {
    if (!purchase) return;
    setForm({ serie: purchase.remisionGuia?.serie || '', correlativo: purchase.remisionGuia?.correlativo || '', fecha: purchase.remisionGuia?.fecha ? purchase.remisionGuia.fecha.slice(0, 10) : '' });
    setEditingSupplierGuide(!purchase.remisionGuia);
  }, [purchase?.id, purchase?.remisionGuia?.serie, purchase?.remisionGuia?.correlativo, purchase?.remisionGuia?.fecha]);

  const guides = useQuery({
    queryKey: ['despatch-guides', 1, purchase?.id],
    queryFn: () => despatchGuideService.list(1, purchase!.id),
    enabled: !!purchase && canIssue,
  });
  const check = useMutation({ mutationFn: despatchGuideService.check, onSuccess: guide => { queryClient.invalidateQueries({ queryKey: ['despatch-guides'] }); toast(despatchStates[guide.status].label); }, onError: error => toast.error(errorMessage(error)) });
  const download = useMutation({ mutationFn: async ({ id, format }: { id: string; format: 'pdf' | 'xml' | 'cdr' }) => despatchGuideService.download(await despatchGuideService.get(id), format), onError: error => toast.error(errorMessage(error)) });

  const saveSupplierGuide = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!purchase) return;
    await updateSupplierGuide.mutateAsync({ id: purchase.id, data: form });
    setEditingSupplierGuide(false);
  };

  const issued: DespatchGuide[] = guides.data?.data || [];
  const supplierGuide = purchase?.remisionGuia;

  return (
    <Modal
      isOpen={!!purchase}
      onClose={onClose}
      title="Guías de remisión"
      size="lg"
      description={purchase && <p className="mt-0.5 text-sm text-gray-500">{documentLabel(purchase)} · {purchase.supplier}{purchase.supplierRuc ? ` · RUC ${purchase.supplierRuc}` : ''}</p>}
    >
      {purchase && <div className="space-y-5">
        {canIssue && <section className="rounded-xl border border-gray-200">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900"><Truck size={16} className="text-primary-600" /> Guías emitidas por Agromax</h3>
              <p className="mt-0.5 text-xs text-gray-500">Emítela cuando tú recoges la mercadería o contratas el transporte.</p>
            </div>
            <WriteAccess><button type="button" onClick={() => { onClose(); navigate(`/purchases/${purchase.id}/despatch-guide`); }} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-700">
              <Plus size={15} /> Emitir guía
            </button></WriteAccess>
          </header>
          <div className="px-4 py-3">
            {guides.isLoading ? <p className="text-sm text-gray-500">Cargando guías…</p>
              : guides.error ? <p role="alert" className="text-sm text-red-700">{errorMessage(guides.error)}</p>
              : issued.length === 0 ? <p className="text-sm text-gray-500">Esta compra todavía no tiene guías emitidas.</p>
              : <ul className="divide-y divide-gray-100">
                {issued.map(guide => <li key={guide.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-gray-900">{guide.number}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${despatchStates[guide.status].color}`}>{despatchStates[guide.status].label}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">Traslado {day(guide.transferDate)} · {guide.transportMode === '01' ? 'Transporte público' : 'Transporte privado'}</p>
                    {guide.sunatDescription && guide.status === 'REJECTED' && <p className="mt-0.5 text-xs text-red-700">{guide.sunatDescription}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {['PENDING', 'UNKNOWN', 'SENDING'].includes(guide.status) && <button type="button" disabled={check.isPending} onClick={() => check.mutate(guide.id)} className={`${small} border-amber-300 text-amber-800 hover:bg-amber-50`}><RefreshCw size={12} /> Consultar SUNAT</button>}
                    <button type="button" disabled={download.isPending} onClick={() => download.mutate({ id: guide.id, format: 'pdf' })} className={small}><FileText size={12} /> PDF</button>
                    <button type="button" disabled={download.isPending} onClick={() => download.mutate({ id: guide.id, format: 'xml' })} className={small}><Download size={12} /> XML</button>
                    {guide.status === 'ACCEPTED' && <button type="button" disabled={download.isPending} onClick={() => download.mutate({ id: guide.id, format: 'cdr' })} className={small}><Download size={12} /> CDR</button>}
                  </div>
                </li>)}
              </ul>}
            {(guides.data?.total || 0) > issued.length && <Link to={`/despatch-guides?purchaseId=${purchase.id}`} onClick={onClose} className="mt-2 inline-block text-xs font-semibold text-primary-700 hover:underline">Ver las {guides.data?.total} guías</Link>}
          </div>
        </section>}

        <section className="rounded-xl border border-gray-200">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900"><ClipboardList size={16} className="text-amber-600" /> Guía del proveedor</h3>
              <p className="mt-0.5 text-xs text-gray-500">Anota la guía que llegó con la mercadería cuando el proveedor hizo el envío.</p>
            </div>
            {supplierGuide && !editingSupplierGuide && !readOnly && <button type="button" onClick={() => setEditingSupplierGuide(true)} className={small}>Editar</button>}
          </header>
          <div className="px-4 py-3">
            {supplierGuide && !editingSupplierGuide
              ? <p className="text-sm text-gray-800"><span className="font-mono font-semibold">{supplierGuide.serie}-{supplierGuide.correlativo}</span>{supplierGuide.fecha && <span className="text-gray-500"> · {new Date(supplierGuide.fecha).toLocaleDateString('es-PE', { timeZone: 'UTC' })}</span>}</p>
              : readOnly ? <p className="text-sm text-gray-500">Sin guía del proveedor registrada.</p>
              : <form onSubmit={saveSupplierGuide} className="grid gap-3 sm:grid-cols-[1fr_1.4fr_1.4fr_auto] sm:items-end">
                <div><label htmlFor="supplier-guide-series" className="mb-1 block text-xs font-medium text-gray-600">Serie</label><input id="supplier-guide-series" value={form.serie} onChange={e => setForm({ ...form, serie: e.target.value.toUpperCase() })} className={field} placeholder="T001" maxLength={4} required /></div>
                <div><label htmlFor="supplier-guide-number" className="mb-1 block text-xs font-medium text-gray-600">Número</label><input id="supplier-guide-number" inputMode="numeric" value={form.correlativo} onChange={e => setForm({ ...form, correlativo: e.target.value.replace(/\D/g, '').slice(0, 8) })} className={field} placeholder="00000001" required /></div>
                <div><label htmlFor="supplier-guide-date" className="mb-1 block text-xs font-medium text-gray-600">Fecha</label><input id="supplier-guide-date" type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} className={field} required /></div>
                <div className="flex gap-2">
                  {supplierGuide && <button type="button" onClick={() => setEditingSupplierGuide(false)} className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancelar</button>}
                  <button type="submit" disabled={updateSupplierGuide.isPending} className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">{updateSupplierGuide.isPending ? 'Guardando…' : 'Guardar'}</button>
                </div>
              </form>}
          </div>
        </section>
      </div>}
    </Modal>
  );
}

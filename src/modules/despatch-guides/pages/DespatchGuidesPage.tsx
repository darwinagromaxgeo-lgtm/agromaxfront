import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Download, FileText, RefreshCw, Truck } from 'lucide-react';
import { despatchGuideService, despatchStates, type DespatchGuide } from '../services/despatchGuideService';

const errorMessage = (error: any) => { const message = error?.response?.data?.message; return Array.isArray(message) ? message[0] : message || error?.message || 'No se pudo completar la operación'; };
const day = (value?: string) => value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('es-PE', { timeZone: 'America/Lima' }) : '—';

export function DespatchGuidesPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const purchaseId = params.get('purchaseId') || undefined;
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const setPage = (next: number) => {
    const updated = new URLSearchParams(params);
    updated.set('page', String(next));
    setParams(updated);
  };
  const status = useQuery({ queryKey: ['despatch-guides-status'], queryFn: despatchGuideService.status });
  const list = useQuery({ queryKey: ['despatch-guides', page, purchaseId], queryFn: () => despatchGuideService.list(page, purchaseId) });
  const check = useMutation({ mutationFn: despatchGuideService.check, onSuccess: guide => { queryClient.invalidateQueries({ queryKey: ['despatch-guides'] }); toast(despatchStates[guide.status].label); }, onError: error => toast.error(errorMessage(error)) });
  const download = useMutation({ mutationFn: async ({ id, format }: { id: string; format: 'pdf' | 'xml' | 'cdr' }) => despatchGuideService.download(await despatchGuideService.get(id), format), onError: error => toast.error(errorMessage(error)) });
  const guides: DespatchGuide[] = list.data?.data || [];
  const pages = Math.max(1, Math.ceil((list.data?.total || 0) / (list.data?.limit || 20)));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Truck size={24} /> {purchaseId ? 'Guías de esta compra' : 'Guías de remisión'}</h1>
        {purchaseId ? <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link to={`/purchases/${purchaseId}`} className="font-semibold text-primary-700 hover:underline">Volver a la compra</Link>
          <Link to="/despatch-guides" className="text-gray-600 hover:underline">Ver todas las guías</Link>
        </div> : <p className="mt-1 text-sm text-gray-600">Para emitir una guía de remisión, abre la compra y elige «Nueva guía».</p>}
      </div>
      {status.data && <p role="status" className={`rounded-xl border p-3 text-sm ${status.data.ready && !status.data.simulation ? 'border-primary-100 bg-primary-50 text-primary-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>{status.data.message}{status.data.series ? ` Serie de esta sucursal: ${status.data.series}.` : ''}</p>}
      {list.isLoading ? <p className="text-sm text-gray-500">Cargando guías…</p> : list.error ? <p role="alert" className="text-sm text-red-700">{errorMessage(list.error)}</p> : guides.length === 0
        ? <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          {purchaseId ? 'Esta compra aún no tiene guías de remisión.' : 'Todavía no hay guías de remisión en esta sucursal.'}
          {' '}<Link to={purchaseId ? `/purchases/${purchaseId}/despatch-guide` : '/purchases'} className="font-semibold text-primary-700 hover:underline">{purchaseId ? 'Nueva guía' : 'Ir a Compras'}</Link>
        </div>
        : <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Guía</th><th className="px-4 py-3">Proveedor</th><th className="px-4 py-3">Compra vinculada</th><th className="px-4 py-3">Traslado</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Archivos</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {guides.map(guide => <tr key={guide.id}>
                <td className="px-4 py-3 font-mono font-semibold text-gray-900">{guide.number}<div className="font-sans text-xs font-normal text-gray-500">Emitida {day(guide.issuedAt)}</div></td>
                <td className="px-4 py-3">{guide.supplierName}<div className="text-xs text-gray-500">RUC {guide.supplierRuc}</div></td>
                <td className="px-4 py-3">
                  {guide.relatedDocument && <div>{guide.relatedDocument}</div>}
                  {guide.purchaseId ? <Link className="whitespace-nowrap font-semibold text-primary-700 hover:underline" to={`/purchases/${guide.purchaseId}`}>Ver compra</Link> : !guide.relatedDocument && '—'}
                </td>
                <td className="px-4 py-3">{day(guide.transferDate)}<div className="text-xs text-gray-500">{guide.transportMode === '01' ? 'Transporte público' : 'Transporte privado'}</div></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${despatchStates[guide.status].color}`}>{despatchStates[guide.status].label}</span>{guide.sunatDescription && guide.status !== 'ACCEPTED' && <div className="mt-1 max-w-xs text-xs text-gray-600">{guide.sunatDescription}</div>}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1">
                  {['PENDING', 'UNKNOWN', 'SENDING'].includes(guide.status) && <button type="button" disabled={check.isPending} onClick={() => check.mutate(guide.id)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-2 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"><RefreshCw size={13} /> Consultar SUNAT</button>}
                  <button type="button" title="Descargar PDF" onClick={() => download.mutate({ id: guide.id, format: 'pdf' })} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"><FileText size={13} /> PDF</button>
                  <button type="button" title="Descargar XML" onClick={() => download.mutate({ id: guide.id, format: 'xml' })} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"><Download size={13} /> XML</button>
                  {guide.status === 'ACCEPTED' && <button type="button" title="Descargar constancia de SUNAT" onClick={() => download.mutate({ id: guide.id, format: 'cdr' })} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"><Download size={13} /> CDR</button>}
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      {pages > 1 && <div className="flex items-center justify-end gap-2 text-sm"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Anterior</button><span>Página {page} de {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Siguiente</button></div>}
    </div>
  );
}

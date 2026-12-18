import toast from 'react-hot-toast';
import { quoteService } from '../services/quoteService';
import { companyService } from '../../companies/services/companyService';
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuotes, useUpdateQuoteStatus } from '../hooks/useQuotes';
import { useProducts } from '../../products/hooks/useProducts';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { useClients } from '../../clients/hooks/useClients';
import { useAuth } from '../../../app/providers/AuthProvider';
import { DataTable } from '../../../shared/components/DataTable';
import { Pagination } from '../../../shared/components/Pagination';
import { Modal } from '../../../shared/components/Modal';
import {
  ScrollText, Download, Printer, CheckCircle2, XCircle,
  ShoppingCart, Clock, TrendingUp, FileCheck2, Eye, Receipt,
} from 'lucide-react';
import { formatQuoteValidity, quoteDaysLeft, quoteDaysLeftLabel } from '../utils/quoteValidity';
import type { Quote, QuoteStatus, Product, Company, Client } from '../../../shared/types';
import { downloadQuotePdf, printQuotePdf } from '../utils/quotePdf';

const STATUS_META: Record<QuoteStatus, { label: string; color: string; border: string; dot: string }> = {
  PENDING:   { label: 'Pendiente', color: 'bg-yellow-100 text-yellow-800 border-yellow-300', border: 'border-l-yellow-400',  dot: 'bg-yellow-400' },
  ACCEPTED:  { label: 'Aceptada',  color: 'bg-blue-100 text-blue-700 border-blue-300',       border: 'border-l-blue-400',   dot: 'bg-blue-400' },
  REJECTED:  { label: 'Rechazada', color: 'bg-gray-100 text-gray-600 border-gray-300',       border: 'border-l-gray-300',   dot: 'bg-gray-400' },
  EXPIRED:   { label: 'Vencida',   color: 'bg-red-100 text-red-700 border-red-300',          border: 'border-l-red-400',    dot: 'bg-red-400' },
  CONVERTED: { label: 'Vendida',   color: 'bg-green-100 text-green-700 border-green-300',    border: 'border-l-green-400',  dot: 'bg-green-500' },
};

const ALL_STATUSES: QuoteStatus[] = ['PENDING', 'ACCEPTED', 'CONVERTED', 'EXPIRED', 'REJECTED'];

export function QuotesPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | ''>('');

  // Fetch current page + all (for counts/KPIs)
  const { data, isLoading } = useQuotes({ page, limit: 20, status: statusFilter || undefined });
  const { data: allData } = useQuotes({ limit: 9999 });

  const { data: productsData } = useProducts({ limit: 500 });
  const { data: companiesData } = useCompanies();
  const { data: clientsData } = useClients();
  const { user } = useAuth();
  const [preparingPdf, setPreparingPdf] = useState(false);
  const updateStatus = useUpdateQuoteStatus();
  const [viewingQuote, setViewingQuote] = useState<Quote | null>(null);
  const [rejectingQuote, setRejectingQuote] = useState<Quote | null>(null);
  const canConvert = (q: Quote) => q.status === 'PENDING' || q.status === 'ACCEPTED';
  const convert = (q: Quote) => navigate(`/pos?fromQuote=${q.id}`);
  const openSale = (q: Quote) => q.convertedSaleId && navigate(`/sales?saleId=${q.convertedSaleId}`);
  const accept = (q: Quote) => updateStatus.mutate({ id: q.id, status: 'ACCEPTED' }, { onSuccess: () => setViewingQuote(current => current?.id === q.id ? { ...current, status: 'ACCEPTED' } : current) });
  const confirmReject = () => {
    if (!rejectingQuote) return;
    const id = rejectingQuote.id;
    updateStatus.mutate({ id, status: 'REJECTED' }, { onSuccess: () => { setRejectingQuote(null); setViewingQuote(current => current?.id === id ? { ...current, status: 'REJECTED' } : current); } });
  };

  const quotes: Quote[] = data?.data || [];
  const total = data?.total || 0;
  const allQuotes: Quote[] = (allData as any)?.data || [];

  const products: Product[] = productsData?.data || [];
  const companies: Company[] = useMemo(() => {
    const raw: any = companiesData;
    return Array.isArray(raw) ? raw : (raw?.data ?? []);
  }, [companiesData]);
  const clients: Client[] = useMemo(() => {
    const raw: any = clientsData;
    return Array.isArray(raw) ? raw : (raw?.data ?? []);
  }, [clientsData]);

  // ── KPI counts ────────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const pending = allQuotes.filter(q => q.status === 'PENDING');
    return {
      total: allQuotes.length,
      pendingCount: pending.length,
      pendingAmount: pending.reduce((s, q) => s + q.total, 0),
      convertedCount: allQuotes.filter(q => q.status === 'CONVERTED').length,
    };
  }, [allQuotes]);

  // ── Per-status counts for filter pills ───────────────────────────────────
  const countByStatus = useMemo(() => {
    const map: Partial<Record<QuoteStatus, number>> = {};
    for (const s of ALL_STATUSES) map[s] = allQuotes.filter(q => q.status === s).length;
    return map;
  }, [allQuotes]);

  const getClient  = (id?: string) => clients.find(c => c.id === id);
  const preparePdf = async (q: Quote, printing = false) => {
    if (preparingPdf) return;
    const target = printing ? window.open('', '_blank') : null;
    if (printing && !target) { toast.error('Permite abrir la ventana de impresión o descarga el PDF'); return; }
    if (target) { target.opener = null; target.document.body.textContent = 'Preparando cotización…'; }
    setPreparingPdf(true);
    try {
      const [quote, latestCompanies]: [Quote, Company[]] = await Promise.all([quoteService.getById(q.id), companyService.getAll()]);
      const ids = [...new Set(quote.items.map(item => item.companyId))];
      const issuerId = quote.companyId || (ids.length === 1 ? ids[0] : undefined);
      const vendor = { name: quote.createdByName || (quote.createdBy === user?.id ? user?.fullName : undefined), email: quote.createdByEmail || (quote.createdBy === user?.id ? user?.email : undefined) };
      const params = { quote, products, company: latestCompanies.find(company => company.id === issuerId), client: getClient(quote.clientId), vendor };
      if (target) await printQuotePdf(params, target); else await downloadQuotePdf(params);
    } catch { target?.close(); toast.error('No se pudo preparar la cotización. Vuelve a intentar'); }
    finally { setPreparingPdf(false); }
  };

  const validColor = (q: Quote) => {
    if (q.status !== 'PENDING' && q.status !== 'ACCEPTED' && q.status !== 'EXPIRED') return 'text-gray-500';
    const days = quoteDaysLeft(q.validUntil);
    return days < 0 ? 'text-red-600' : days <= 3 ? 'text-orange-600' : 'text-gray-500';
  };

  // ── Desktop columns ───────────────────────────────────────────────────────
  const columns = [
    {
      key: 'quoteNumber', header: 'Nº Cotización',
      render: (q: Quote) => <div><span className="font-mono font-semibold text-gray-800">{q.quoteNumber}</span><div className="text-xs text-gray-500">Emitida {new Date(q.issueDate).toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}</div></div>,
    },
    {
      key: 'validUntil', header: 'Válida hasta',
      render: (q: Quote) => {
        const days = quoteDaysLeft(q.validUntil);
        return (
          <span className={`${validColor(q)} ${days <= 3 ? 'font-medium' : ''}`}>
            {formatQuoteValidity(q.validUntil)}
            {q.status === 'PENDING' && days >= 0 && <span className="text-xs text-gray-400 ml-1">({quoteDaysLeftLabel(days)})</span>}
          </span>
        );
      },
    },
    { key: 'clientName', header: 'Cliente', render: (q: Quote) => <div className="whitespace-normal break-words max-w-[12rem]">{q.clientName || <span className="text-gray-400">—</span>}</div> },
    { key: 'total',  header: 'Total',  render: (q: Quote) => <span className="font-semibold">S/ {q.total.toFixed(2)}</span> },
    {
      key: 'status', header: 'Estado',
      render: (q: Quote) => {
        const meta = STATUS_META[q.status];
        return <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${meta.color}`}>{meta.label}</span>;
      },
    },
    {
      key: 'actions', header: '',
      render: (q: Quote) => (
        <div className="flex items-center gap-0.5">
          <button onClick={(e) => { e.stopPropagation(); setViewingQuote(q); }} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-primary-700 hover:bg-primary-50 rounded"><Eye size={15} /> Ver</button>
          <button onClick={(e) => { e.stopPropagation(); preparePdf(q); }} className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded" disabled={preparingPdf} title="Descargar PDF" aria-label={`Descargar PDF de ${q.quoteNumber}`}><Download size={15} /></button>
          <button onClick={(e) => { e.stopPropagation(); preparePdf(q, true); }} className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded" disabled={preparingPdf} title="Ver / imprimir PDF" aria-label={`Imprimir ${q.quoteNumber}`}><Printer size={15} /></button>
          {canConvert(q) && (
            <button onClick={(e) => { e.stopPropagation(); convert(q); }} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-50 rounded"><ShoppingCart size={15} /> Vender</button>
          )}
          {q.status === 'CONVERTED' && q.convertedSaleId && (
            <button onClick={(e) => { e.stopPropagation(); openSale(q); }} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-50 rounded"><Receipt size={15} /> Ver venta</button>
          )}
          {q.status === 'PENDING' && (
            <>
              <button onClick={(e) => { e.stopPropagation(); accept(q); }} disabled={updateStatus.isPending} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded disabled:opacity-40"><CheckCircle2 size={15} /> Aceptar</button>
              <button onClick={(e) => { e.stopPropagation(); setRejectingQuote(q); }} disabled={updateStatus.isPending} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded disabled:opacity-40"><XCircle size={15} /> Rechazar</button>
            </>
          )}
        </div>
      ),
    },
  ];

  // ════════════════════════════════════════════════════════════════════════════
  return (
    <div>
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <ScrollText size={24} className="text-primary-600" /> Cotizaciones
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gestiona y convierte tus cotizaciones en ventas</p>
        </div>
      </div>

      {/* ── KPI banner ── */}
      {allQuotes.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <div className="bg-white border border-gray-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
              <ScrollText size={18} className="text-primary-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Total</div>
              <div className="text-xl font-bold text-gray-800">{kpis.total}</div>
            </div>
          </div>

          <div className="bg-white border border-yellow-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-yellow-50 flex items-center justify-center flex-shrink-0">
              <Clock size={18} className="text-yellow-500" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Pendientes</div>
              <div className="text-xl font-bold text-yellow-700">{kpis.pendingCount}</div>
            </div>
          </div>

          <div className="bg-white border border-blue-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
              <TrendingUp size={18} className="text-blue-500" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Monto pendiente</div>
              <div className="text-lg font-bold text-blue-700">S/ {kpis.pendingAmount.toFixed(2)}</div>
            </div>
          </div>

          <div className="bg-white border border-green-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
              <FileCheck2 size={18} className="text-green-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Convertidas</div>
              <div className="text-xl font-bold text-green-700">{kpis.convertedCount}</div>
            </div>
          </div>
        </div>
      )}

      {/* ── Status filter pills with counts ── */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-4 px-4 lg:mx-0 lg:px-0 lg:flex-wrap scrollbar-hide">
        <button
          onClick={() => { setStatusFilter(''); setPage(1); }}
          className={`whitespace-nowrap flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors flex items-center gap-1.5 ${statusFilter === '' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'}`}
        >
          Todas
          <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${statusFilter === '' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>
            {allQuotes.length}
          </span>
        </button>
        {ALL_STATUSES.map(s => {
          const meta = STATUS_META[s];
          const count = countByStatus[s] ?? 0;
          const active = statusFilter === s;
          return (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setPage(1); }}
              className={`whitespace-nowrap flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors flex items-center gap-1.5 ${active ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'}`}
            >
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${active ? 'bg-white' : meta.dot}`} />
              {meta.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${active ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Mobile cards ── */}
      <div className="lg:hidden space-y-3">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400 text-sm">Cargando...</div>
        ) : quotes.length === 0 ? (
          <div className="py-16 text-center">
            <ScrollText size={40} className="mx-auto mb-3 text-gray-200" />
            <p className="text-sm font-medium text-gray-400">Sin cotizaciones</p>
            <p className="text-xs text-gray-300 mt-1">Crea una desde el POS al finalizar una venta</p>
          </div>
        ) : quotes.map(q => {
          const meta   = STATUS_META[q.status];
          const days   = quoteDaysLeft(q.validUntil);
          const vc     = validColor(q);
          return (
            <div
              key={q.id}
              className={`bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden border-l-4 ${meta.border}`}
            >
              <div className="p-4">
                {/* Top row: number + badge */}
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-gray-800">{q.quoteNumber}</span>
                    {q.clientName && (
                      <div className="text-xs text-gray-500 mt-0.5 truncate">{q.clientName}</div>
                    )}
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium border flex-shrink-0 ${meta.color}`}>
                    {meta.label}
                  </span>
                </div>

                {/* Dates + total */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="text-xs text-gray-400 space-y-0.5">
                    <div>Emisión: <span className="text-gray-600">{new Date(q.issueDate).toLocaleDateString('es-PE')}</span></div>
                    <div className={vc}>
                      Válida hasta: {formatQuoteValidity(q.validUntil)}
                      {q.status === 'PENDING' && days >= 0 && <span className="ml-1 text-gray-400">({quoteDaysLeftLabel(days)})</span>}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="font-bold text-gray-800 text-lg">S/ {q.total.toFixed(2)}</div>
                    <div className="text-[11px] text-gray-400">{q.items.length} ítem{q.items.length !== 1 ? 's' : ''}</div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setViewingQuote(q)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 border border-primary-200 rounded-lg transition-colors"
                  >
                    <Eye size={13} /> Ver
                  </button>
                  <button
                    disabled={preparingPdf}
                    onClick={() => preparePdf(q)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-600 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors"
                  >
                    <Download size={13} /> Descargar
                  </button>
                  <button
                    disabled={preparingPdf}
                    onClick={() => preparePdf(q, true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-600 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors"
                  >
                    <Printer size={13} /> Imprimir
                  </button>
                  {q.status === 'CONVERTED' && q.convertedSaleId && (
                    <button
                      onClick={() => openSale(q)}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg transition-colors"
                    >
                      <Receipt size={13} /> Ver venta
                    </button>
                  )}
                  {canConvert(q) && (
                    <button
                      onClick={() => convert(q)}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg transition-colors"
                    >
                      <ShoppingCart size={13} /> Convertir a venta
                    </button>
                  )}
                  {q.status === 'PENDING' && (
                    <>
                      <button
                        onClick={() => accept(q)}
                        disabled={updateStatus.isPending}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors disabled:opacity-40"
                      >
                        <CheckCircle2 size={13} /> Aceptar
                      </button>
                      <button
                        onClick={() => setRejectingQuote(q)}
                        disabled={updateStatus.isPending}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors disabled:opacity-40"
                      >
                        <XCircle size={13} /> Rechazar
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Desktop table ── */}
      <div className="hidden lg:block">
        {isLoading || quotes.length > 0 ? (
          <DataTable columns={columns} data={quotes} isLoading={isLoading} hoverClass="hover:bg-primary-50" onRowClick={setViewingQuote} />
        ) : (
          <div className="py-16 text-center bg-white rounded-xl shadow-card">
            <ScrollText size={40} className="mx-auto mb-3 text-gray-200" />
            <p className="text-sm font-medium text-gray-400">Sin cotizaciones</p>
            <p className="text-xs text-gray-300 mt-1">Crea una desde el POS al finalizar una venta</p>
          </div>
        )}
      </div>

      <Pagination page={page} totalPages={Math.ceil(total / 20)} onPageChange={setPage} />

      {/* ── Detalle ── */}
      <Modal isOpen={!!viewingQuote} onClose={() => setViewingQuote(null)} title={viewingQuote ? `Cotización ${viewingQuote.quoteNumber}` : 'Cotización'} size="lg">
        {viewingQuote && (() => {
          const q = viewingQuote;
          const meta = STATUS_META[q.status];
          const days = quoteDaysLeft(q.validUntil);
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${meta.color}`}>{meta.label}</span>
                {q.createdByName && <span className="text-xs text-gray-500">Elaborada por {q.createdByName}</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="bg-gray-50 rounded-lg p-3"><span className="block text-xs text-gray-500">Cliente</span><span className="font-medium break-words">{q.clientDetails?.name || q.clientName || 'Cliente ocasional'}</span>{q.clientDetails?.documentNumber && <span className="block text-xs text-gray-500">{q.clientDetails.documentNumber}</span>}</div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="block text-xs text-gray-500">Emisión</span><span className="font-medium">{new Date(q.issueDate).toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="block text-xs text-gray-500">Válida hasta</span><span className={`font-medium ${validColor(q)}`}>{formatQuoteValidity(q.validUntil)}</span>{q.status === 'PENDING' && days >= 0 && <span className="block text-xs text-gray-500">{quoteDaysLeftLabel(days)}</span>}</div>
              </div>
              <div className="border rounded-lg overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Producto</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Cant.</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 whitespace-nowrap">P. Unit.</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {q.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2"><div className="font-medium">{item.productName || products.find(p => p.id === item.productId)?.name || item.productId}</div>{item.unit && <div className="text-xs text-gray-400">{item.unit}</div>}</td>
                        <td className="px-3 py-2 text-right">{item.quantity}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">S/ {item.unitPrice.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right font-medium whitespace-nowrap">S/ {item.subtotal.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {q.notes && <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700 whitespace-pre-line"><span className="block text-xs text-gray-500">Observaciones</span>{q.notes}</p>}
              <div className="bg-primary-50 p-3 rounded-lg flex items-center justify-between">
                <span className="text-sm font-medium text-primary-800">Total</span>
                <span className="text-xl font-bold text-primary-700">S/ {q.total.toFixed(2)}</span>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" disabled={preparingPdf} onClick={() => preparePdf(q)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"><Download size={15} /> PDF</button>
                <button type="button" disabled={preparingPdf} onClick={() => preparePdf(q, true)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"><Printer size={15} /> Imprimir</button>
                {q.status === 'PENDING' && <button type="button" disabled={updateStatus.isPending} onClick={() => setRejectingQuote(q)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"><XCircle size={15} /> Rechazar</button>}
                {q.status === 'PENDING' && <button type="button" disabled={updateStatus.isPending} onClick={() => accept(q)} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40"><CheckCircle2 size={15} /> Marcar aceptada</button>}
                {canConvert(q) && <button type="button" onClick={() => convert(q)} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700"><ShoppingCart size={15} /> Convertir en venta</button>}
                {q.status === 'CONVERTED' && q.convertedSaleId && <button type="button" onClick={() => openSale(q)} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700"><Receipt size={15} /> Ver venta</button>}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── Confirmar rechazo ── */}
      <Modal isOpen={!!rejectingQuote} onClose={() => { if (!updateStatus.isPending) setRejectingQuote(null); }} title="Rechazar cotización">
        {rejectingQuote && (
          <div className="space-y-4">
            <p className="text-sm text-gray-700">¿Marcar la cotización <span className="font-semibold">{rejectingQuote.quoteNumber}</span>{rejectingQuote.clientName ? ` de ${rejectingQuote.clientName}` : ''} como rechazada? Ya no podrá convertirse en venta.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={updateStatus.isPending} onClick={() => setRejectingQuote(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancelar</button>
              <button type="button" disabled={updateStatus.isPending} onClick={confirmReject} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{updateStatus.isPending ? 'Guardando…' : 'Rechazar cotización'}</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

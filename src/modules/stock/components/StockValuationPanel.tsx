import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button } from '../../../shared/components/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { Pagination } from '../../../shared/components/Pagination';
import { SelectField } from '../../../shared/components/SelectField';
import type { Category, Company } from '../../../shared/types';
import { categoryAndDescendants } from '../../../shared/utils/categoryScope';
import { stockService } from '../services/stockService';
import { stockCostDocument, stockValuationSubtotal, stockValuationTotal, type StockValuationRow } from '../utils/stockValuation';

const PAGE_SIZE = 25;
const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const unitMoney = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 4 });
const quantity = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 });
const formatDate = (date?: string) => date ? date.slice(0, 10).split('-').reverse().join('/') : '';

interface Props {
  branch: { id: string; name: string };
  company?: Company;
  companies: Company[];
  categories: Category[];
  onCompanyChange: (id: string) => void;
}

export function StockValuationPanel({ branch, company, companies, categories, onCompanyChange }: Props) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['stock', 'valuation', branch.id, company?.id],
    queryFn: () => stockService.getValuation(company!.id),
    enabled: !!company,
  });
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [page, setPage] = useState(1);

  const categoryNames = new Map(categories.map(category => [category.id, category.name]));
  const categoryIds = categoryAndDescendants(categories, categoryId);
  const term = normalize(search);
  const rows = (data ?? []).filter(row =>
    (!categoryId || (row.categoryId && categoryIds.has(row.categoryId)))
    && (!onlyMissing || !row.purchase)
    && normalize(row.name).includes(term),
  );
  const missing = rows.filter(row => !row.purchase).length;
  const total = stockValuationTotal(rows);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visiblePage = Math.min(page, totalPages);
  const purchaseLink = (row: StockValuationRow) => row.purchase ? (
    <Link to={`/purchases/${row.purchase.id}`} className="font-medium text-primary-700 hover:underline">
      {stockCostDocument(row.purchase) || 'Ver compra'}
    </Link>
  ) : '—';
  const subtotal = (row: StockValuationRow) => row.purchase ? money.format(stockValuationSubtotal(row)!) : '—';
  const cost = (row: StockValuationRow) => row.purchase ? unitMoney.format(row.purchase.unitCost) : 'Sin costo';

  const exportExcel = async () => {
    setDownloading(true);
    try {
      const xlsx = await import('xlsx');
      const date = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
      const workbook = xlsx.utils.book_new();
      const sheet = xlsx.utils.aoa_to_sheet([
        ['Stock valorizado · Estimación al último costo'],
        ['Sucursal', branch.name], ['Empresa', company?.name ?? ''], ['Fecha de consulta', date],
        ['Método', 'Existencias actuales × último costo de adquisición registrado en una compra recibida'],
        ['Valor estimado (S/)', rows.length > missing ? total : null], ['Productos sin costo', missing], [],
        ['Producto', 'Categoría', 'Cantidad', 'Unidad', 'Costo unitario (S/)', 'Subtotal (S/)', 'Fecha de costo', 'Comprobante', 'Estado'],
        ...rows.map(row => [
          row.name, categoryNames.get(row.categoryId ?? '') ?? '', row.quantity, row.unit ?? '',
          row.purchase?.unitCost ?? null, stockValuationSubtotal(row) ?? null,
          formatDate(row.purchase?.date), stockCostDocument(row.purchase),
          row.purchase ? (row.isActive === false ? 'Inactivo' : 'Con costo') : 'Sin costo',
        ]),
      ]);
      sheet['!cols'] = [44, 23, 14, 14, 20, 20, 16, 28, 16].map(wch => ({ wch }));
      xlsx.utils.book_append_sheet(workbook, sheet, 'Stock valorizado');
      xlsx.writeFile(workbook, `stock_valorizado_${date}.xlsx`);
    } catch { toast.error('No se pudo exportar el stock valorizado'); }
    finally { setDownloading(false); }
  };

  return (
    <section aria-label="Stock valorizado" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Stock valorizado</h2>
          <p className="text-sm text-gray-600">Existencias actuales × último costo de adquisición registrado en una compra recibida.</p>
        </div>
        <Button variant="secondary" icon={Download} disabled={!rows.length || isError} loading={downloading} onClick={() => void exportExcel()}>Exportar Excel</Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <SelectField aria-label="Empresa del stock valorizado" value={company?.id ?? ''} onChange={event => { onCompanyChange(event.target.value); setPage(1); }} className="w-full">
          {!companies.length && <option value="">Sin empresas asignadas</option>}
          {companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField>
        <input type="search" aria-label="Buscar en stock valorizado" placeholder="Buscar producto…" className="rounded-lg border border-gray-200 px-3 py-2 text-sm" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
        <SelectField aria-label="Categoría del stock valorizado" value={categoryId} onChange={event => { setCategoryId(event.target.value); setPage(1); }} className="w-full">
          <option value="">Todas las categorías</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </SelectField>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={onlyMissing} onChange={event => { setOnlyMissing(event.target.checked); setPage(1); }} />
        Ver solo productos sin costo
      </label>
      {isError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        No se pudo consultar el stock valorizado. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Reintentar</button>
      </p> : <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['Productos con stock', rows.length],
            ['Sin costo de referencia', missing],
            ['Valor estimado', rows.length > missing ? money.format(total) : '—'],
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="text-sm text-gray-600">{label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-gray-900">{isPending && company ? '—' : value}</p>
          </div>)}
        </div>
        <DataTable
          data={rows.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE).map(row => ({ ...row, id: row.productId }))}
          isLoading={isPending && !!company}
          emptyState="No hay productos con stock para los filtros seleccionados."
          columns={[
            { key: 'name', header: 'Producto', wrap: true, render: row => <>{row.name}{row.isActive === false && <span className="ml-2 text-xs text-gray-500">Inactivo</span>}</> },
            { key: 'quantity', header: 'Existencias', render: row => `${quantity.format(row.quantity)} ${row.unit ?? ''}` },
            { key: 'cost', header: 'Último costo', render: cost },
            { key: 'subtotal', header: 'Subtotal', render: subtotal },
            { key: 'date', header: 'Fecha del costo', render: row => formatDate(row.purchase?.date) || '—' },
            { key: 'document', header: 'Comprobante', render: purchaseLink },
          ]}
          mobileCard={row => <article className="space-y-2 rounded-xl border border-gray-200 bg-white p-3">
            <h3 className="font-semibold text-gray-900">{row.name}</h3>
            <p className="text-sm text-gray-700">{quantity.format(row.quantity)} {row.unit} · {cost(row)} por unidad</p>
            <p className="text-sm text-gray-700">Subtotal <strong>{subtotal(row)}</strong></p>
            {row.purchase && <p className="text-sm">{formatDate(row.purchase.date)} · {purchaseLink(row)}</p>}
          </article>}
        />
        <Pagination page={visiblePage} totalPages={totalPages} onPageChange={setPage} />
        {missing > 0 && <p className="text-sm text-gray-600">Los productos sin costo de referencia aparecen en el reporte y se excluyen del valor estimado.</p>}
      </>}
    </section>
  );
}

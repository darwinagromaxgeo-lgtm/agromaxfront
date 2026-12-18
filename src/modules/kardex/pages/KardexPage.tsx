import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useKardex } from '../hooks/useKardex';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { useInventoryCatalog } from '../../products/hooks/useProducts';
import { normalizeProductText } from '../../../shared/utils/productPresentation';
import { DataTable } from '../../../shared/components/DataTable';
import { Pagination } from '../../../shared/components/Pagination';
import { ClipboardList, Search, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import type { Company, Product } from '../../../shared/types';

const MOVEMENT_LABELS: Record<string, { label: string; color: string; isEntry: boolean }> = {
  PURCHASE: { label: 'Compra', color: 'bg-primary-100 text-primary-800', isEntry: true },
  SALE: { label: 'Venta', color: 'bg-red-100 text-red-800', isEntry: false },
  ADJUSTMENT_IN: { label: 'Ajuste +', color: 'bg-blue-100 text-blue-800', isEntry: true },
  ADJUSTMENT_OUT: { label: 'Ajuste -', color: 'bg-orange-100 text-orange-800', isEntry: false },
  TRANSFER_IN: { label: 'Transf. entrada', color: 'bg-purple-100 text-purple-800', isEntry: true },
  TRANSFER_OUT: { label: 'Transf. salida', color: 'bg-yellow-100 text-yellow-800', isEntry: false },
  LOAN_OUT: { label: 'Préstamo', color: 'bg-indigo-100 text-indigo-800', isEntry: false },
  LOAN_RETURN: { label: 'Dev. préstamo', color: 'bg-teal-100 text-teal-800', isEntry: true },
};

interface StockMovement {
  id: string;
  productId: string;
  productName?: string;
  companyId: string;
  movementType: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  referenceType?: string;
  description: string;
  userId?: string;
  date: string;
}

export function KardexPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [companyId, setCompanyId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [movementType, setMovementType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: companies } = useCompanies();
  const catalog = useInventoryCatalog();

  const companyList = Array.isArray(companies) ? companies : [];
  const products = catalog.data?.data || [];

  const [selectedProductId, setSelectedProductId] = useState('');

  const params: any = { page, limit: 25 };
  if (companyId) params.companyId = companyId;
  if (selectedProductId) params.productId = selectedProductId;
  if (movementType) params.movementType = movementType;
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;

  const { data, isLoading } = useKardex(params);
  const movements = data?.data || [];
  const total = data?.total || 0;

  const getProductName = (id: string) => products.find((p: Product) => p.id === id)?.name || id;
  const getCompanyName = (id: string) => companyList.find((c: Company) => c.id === id)?.name || id;

  const terms = normalizeProductText(productSearch).split(/[^a-z0-9]+/).filter(Boolean);
  const filteredProducts = terms.length ? products.filter(product => {
    const name = normalizeProductText(product.name).replace(/[^a-z0-9]+/g, '');
    return terms.every(term => name.includes(term));
  }) : [];

  const selectProduct = (id: string) => {
    setSelectedProductId(id);
    setProductSearch('');
    setPage(1);
  };

  const resetFilters = () => {
    setCompanyId('');
    setSelectedProductId('');
    setProductSearch('');
    setMovementType('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  // Con una sola empresa (o filtrando por una) la columna Empresa repite el mismo valor en cada fila.
  const showCompanyColumn = !companyId && new Set(movements.map((m: StockMovement) => m.companyId)).size > 1;

  const columns = [
    {
      key: 'date', header: 'Fecha', render: (item: StockMovement) => (
        <div className="leading-tight">
          <span className="block">{new Date(item.date).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
          <span className="block text-xs text-gray-400">{new Date(item.date).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      ),
    },
    {
      key: 'productId', header: 'Producto', render: (item: StockMovement) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); navigate(`/kardex/product/${item.productId}`); }}
          className="font-medium text-primary-700 hover:text-primary-900 hover:underline text-left max-w-[260px] truncate block"
          title={item.productName || getProductName(item.productId)}
        >
          {item.productName || getProductName(item.productId)}
        </button>
      ),
    },
    ...(showCompanyColumn ? [{ key: 'companyId', header: 'Empresa', render: (item: StockMovement) => <span className="block max-w-[200px] truncate text-xs" title={getCompanyName(item.companyId)}>{getCompanyName(item.companyId)}</span> }] : []),
    {
      key: 'movementType', header: 'Tipo', render: (item: StockMovement) => {
        const info = MOVEMENT_LABELS[item.movementType] || { label: item.movementType, color: 'bg-gray-100 text-gray-800' };
        return <span className={`px-2 py-1 rounded-full text-xs font-medium ${info.color}`}>{info.label}</span>;
      },
    },
    {
      key: 'quantity', header: 'Cantidad', render: (item: StockMovement) => {
        const info = MOVEMENT_LABELS[item.movementType];
        return info?.isEntry
          ? <span className="text-primary-600 font-semibold flex items-center gap-1"><ArrowUpCircle size={14} /> +{item.quantity}</span>
          : <span className="text-red-600 font-semibold flex items-center gap-1"><ArrowDownCircle size={14} /> -{item.quantity}</span>;
      },
    },
    {
      key: 'balance', header: 'Saldo', render: (item: StockMovement) => (
        <span className="text-gray-500">{item.previousStock} → <span className="font-semibold text-gray-800">{item.newStock}</span></span>
      ),
    },
    {
      key: 'description', header: 'Descripción', render: (item: StockMovement) =>
        <span className="text-sm text-gray-600 max-w-[280px] truncate block" title={item.description}>{item.description}</span>,
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <ClipboardList size={24} /> Kardex
        </h1>
        <button onClick={resetFilters} className="text-sm text-gray-500 hover:text-gray-700 underline">Limpiar filtros</button>
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="col-span-2 lg:col-span-1">
            <label className="block text-xs font-medium text-gray-500 mb-1">Empresa</label>
            <select value={companyId} onChange={(e) => { setCompanyId(e.target.value); setPage(1); }} className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-primary-500">
              <option value="">Todas</option>
              {companyList.map((c: Company) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <label htmlFor="kardex-product" className="block text-xs font-medium text-gray-500 mb-1">Producto</label>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                id="kardex-product"
                type="search"
                autoComplete="off"
                placeholder="Buscar producto..."
                value={selectedProductId ? getProductName(selectedProductId) : productSearch}
                onChange={(e) => { setProductSearch(e.target.value); setSelectedProductId(''); setPage(1); }}
                onFocus={(e) => { if (selectedProductId) e.target.select(); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredProducts.length === 1) selectProduct(filteredProducts[0].id);
                  if (e.key === 'Escape') selectProduct('');
                }}
                className="w-full pl-8 pr-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
              />
              {terms.length > 0 && !selectedProductId && (
                <div className="absolute z-10 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {catalog.isLoading ? (
                    <p role="status" className="px-3 py-2 text-sm text-gray-500">Cargando productos…</p>
                  ) : catalog.isError && !catalog.data ? (
                    <button type="button" className="px-3 py-2 text-sm text-red-700" onClick={() => catalog.refetch()}>
                      No se pudo cargar el catálogo. Reintentar
                    </button>
                  ) : filteredProducts.length === 0 ? (
                    <p role="status" className="px-3 py-2 text-sm text-gray-500">Sin productos coincidentes</p>
                  ) : filteredProducts.map(p => (
                    <button type="button" key={p.id} onClick={() => selectProduct(p.id)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 border-b last:border-b-0">
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <label className="block text-xs font-medium text-gray-500 mb-1">Tipo movimiento</label>
            <select value={movementType} onChange={(e) => { setMovementType(e.target.value); setPage(1); }} className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-primary-500">
              <option value="">Todos</option>
              <option value="PURCHASE">Compra</option>
              <option value="SALE">Venta</option>
              <option value="ADJUSTMENT_IN">Ajuste +</option>
              <option value="ADJUSTMENT_OUT">Ajuste -</option>
              <option value="TRANSFER_IN">Transf. entrada</option>
              <option value="TRANSFER_OUT">Transf. salida</option>
              <option value="LOAN_OUT">Préstamo</option>
              <option value="LOAN_RETURN">Dev. préstamo</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
            <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
            <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" />
          </div>
        </div>
      </div>

      {/* ── Mobile cards ── */}
      <div className="lg:hidden space-y-2">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400 text-sm">Cargando...</div>
        ) : movements.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <ClipboardList size={40} className="mx-auto mb-3 text-gray-300" />
            <p className="text-sm">No hay movimientos con los filtros seleccionados.</p>
          </div>
        ) : movements.map((item: StockMovement) => {
          const info = MOVEMENT_LABELS[item.movementType] || { label: item.movementType, color: 'bg-gray-100 text-gray-800', isEntry: true };
          return (
            <div key={item.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-3">
              {/* Row 1: date + type badge */}
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs text-gray-400">
                  {new Date(item.date).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                  {' '}
                  <span className="text-gray-300">
                    {new Date(item.date).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 ${info.color}`}>{info.label}</span>
              </div>

              {/* Row 2: product + company */}
              <button
                onClick={() => navigate(`/kardex/product/${item.productId}`)}
                className="text-sm font-medium text-primary-700 hover:text-primary-900 hover:underline text-left block mb-0.5 truncate w-full"
              >
                {item.productName || getProductName(item.productId)}
              </button>
              <div className="text-xs text-gray-400 mb-2">{getCompanyName(item.companyId)}</div>

              {/* Row 3: entry/exit + stock flow */}
              <div className="flex items-center gap-3 text-xs">
                {info.isEntry ? (
                  <span className="text-primary-600 font-semibold flex items-center gap-1">
                    <ArrowUpCircle size={13} /> +{item.quantity}
                  </span>
                ) : (
                  <span className="text-red-600 font-semibold flex items-center gap-1">
                    <ArrowDownCircle size={13} /> -{item.quantity}
                  </span>
                )}
                <span className="text-gray-400">{item.previousStock} → <span className="font-semibold text-gray-700">{item.newStock}</span></span>
              </div>

              {/* Row 4: description */}
              {item.description && (
                <div className="text-xs text-gray-400 mt-1.5 truncate">{item.description}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Desktop table ── */}
      {(isLoading || movements.length > 0) && (
        <div className="hidden lg:block">
          <DataTable columns={columns} data={movements} isLoading={isLoading} />
        </div>
      )}

      <Pagination page={page} totalPages={Math.ceil(total / 25)} onPageChange={setPage} />

      {!isLoading && movements.length === 0 && (
        <div className="hidden lg:block text-center py-8 text-gray-500">
          <ClipboardList size={48} className="mx-auto mb-3 text-gray-300" />
          <p>No hay movimientos registrados con los filtros seleccionados.</p>
          <p className="text-sm mt-1">Los movimientos se registran automáticamente al crear compras, ventas, ajustes y transferencias.</p>
        </div>
      )}
    </div>
  );
}

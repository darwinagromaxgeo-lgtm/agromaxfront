import { SelectField } from '../../../shared/components/SelectField';
import { useAccountingReadOnly } from '../../../shared/components/WriteAccess';
import { useState, useMemo, type ReactNode } from 'react';
import { useDashboardSummary, useCreditsSummary, useSalesChart, useCategorySales, useTopSuppliers, useCategorySalesChart, useExchangeRate, usePurchaseByCategory, useFinancialOverview, useCategoryPurchaseChart, useSubcategorySalesChart, useSubcategoryPurchaseChart } from '../hooks/useDashboard';
import { useCategories } from '../../categories/hooks/useCategories';
import { useAPAlerts } from '../../accounts-payable/hooks/useAccountsPayable';
import { useAuth } from '../../../app/providers/AuthProvider';
import { DollarSign, CreditCard, FileText, AlertTriangle, Clock, Truck, ShoppingCart, Package, BarChart3, Wallet, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie, Sector,
} from 'recharts';
import type { AccountPayable } from '../../../shared/types';
import { apPendingInCurrency, formatAmount, formatDueDate } from '../../accounts-payable/utils/apAmounts';
import { can } from '../../../shared/utils/permissions';

const CHART_COLORS = ['#16a34a', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
const SUPPLIER_COLORS = ['#15803d', '#0ea5e9', '#f43f5e', '#84cc16', '#fb923c'];
/** Calendar day in Lima (toISOString would give tomorrow's date after 7 p.m.). */
function toInputDate(d: Date) {
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
}

function last30Days() {
  const now = new Date();
  return { start: toInputDate(new Date(now.getTime() - 29 * 86400000)), end: toInputDate(now) };
}

function thisMonth() {
  const end = toInputDate(new Date());
  return { start: `${end.slice(0, 8)}01`, end };
}

const money = (value?: number | null) => `S/ ${(value ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd = (value?: number | null) => `$ ${(value ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type QueryState = { isLoading: boolean; isError: boolean; refetch: () => unknown };

function QueryMessage({ query, children }: { query: QueryState; children?: ReactNode }) {
  if (query.isLoading) return <>Cargando...</>;
  if (query.isError) {
    return (
      <span role="alert" className="flex flex-col items-center gap-2 text-red-600">
        No se pudieron cargar los datos
        <button type="button" onClick={() => query.refetch()} className="min-h-10 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50">Reintentar</button>
      </span>
    );
  }
  return <>{children}</>;
}

/** Shows loading, error (with retry) or empty states instead of an empty chart. */
function ChartBox({ query, empty, emptyText, height, children }: { query: QueryState; empty: boolean; emptyText: string; height: number; children: ReactNode }) {
  if (query.isLoading || query.isError || empty) {
    return <div className="flex items-center justify-center text-center text-gray-400 text-sm" style={{ height }}><QueryMessage query={query}>{emptyText}</QueryMessage></div>;
  }
  return <>{children}</>;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function formatDateLong(d: Date) {
  return d.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function DateRangeFilter({ range, onChange, onReset, resetLabel }: {
  range: { start: string; end: string };
  onChange: (r: { start: string; end: string }) => void;
  onReset: () => void;
  resetLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <label className="flex items-center gap-2 text-xs text-gray-500">Desde
      <input
        type="date"
        value={range.start}
        max={range.end}
        onChange={(e) => onChange({ ...range, start: e.target.value })}
        className="min-h-10 border border-gray-200 rounded-lg px-2 py-1 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-500"
      /></label>
      <label className="flex items-center gap-2 text-xs text-gray-500">Hasta
      <input
        type="date"
        value={range.end}
        min={range.start}
        max={toInputDate(new Date())}
        onChange={(e) => onChange({ ...range, end: e.target.value })}
        className="min-h-10 border border-gray-200 rounded-lg px-2 py-1 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-500"
      /></label>
      <button type="button" onClick={onReset} className="min-h-10 px-2 text-xs text-primary-600 hover:underline font-medium">{resetLabel}</button>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, sublabel, accent }: {
  icon: any;
  label: string;
  value: string;
  sublabel?: string;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-card p-5 hover:shadow-card-hover transition-shadow">
      <div className="flex items-center gap-2 text-xs font-medium text-gray-400 uppercase tracking-wider mb-3">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accent}`}>
          <Icon size={14} />
        </div>
        {label}
      </div>
      <div className="text-2xl font-bold text-gray-800">{value}</div>
      {sublabel && <div className="text-xs text-gray-400 mt-1">{sublabel}</div>}
    </div>
  );
}

function QuickAction({ icon: Icon, label, onClick, accent }: {
  icon: any;
  label: string;
  onClick: () => void;
  accent: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-white rounded-xl shadow-card p-5 hover:shadow-card-hover transition-all text-left group"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-3 ${accent}`}>
        <Icon size={20} />
      </div>
      <div className="text-sm font-medium text-gray-700 group-hover:text-primary-700">{label}</div>
    </button>
  );
}

export function DashboardPage() {
  const readOnly = useAccountingReadOnly();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [period, setPeriod] = useState('daily');
  const [salesRange, setSalesRange] = useState(last30Days);
  const [catChartRange, setCatChartRange] = useState(thisMonth);
  const [chartRange, setChartRange] = useState(thisMonth);
  const [disabledCats, setDisabledCats] = useState<Set<string>>(new Set());
  const [disabledPurchaseCats, setDisabledPurchaseCats] = useState<Set<string>>(new Set());
  const [purchaseCatChartRange, setPurchaseCatChartRange] = useState(thisMonth);
  const [subcatSalesParent, setSubcatSalesParent] = useState<string>('');
  const [subcatSalesRange, setSubcatSalesRange] = useState(thisMonth);
  const [disabledSubcatSales, setDisabledSubcatSales] = useState<Set<string>>(new Set());
  const [subcatPurchaseParent, setSubcatPurchaseParent] = useState<string>('');
  const [subcatPurchaseRange, setSubcatPurchaseRange] = useState(thisMonth);
  const [disabledSubcatPurchase, setDisabledSubcatPurchase] = useState<Set<string>>(new Set());
  const [exchangeDays, setExchangeDays] = useState(7);
  const [pieDetail, setPieDetail] = useState<{ label: string; pen: number; usd?: number; x: number; y: number } | null>(null);

  const summaryQuery = useDashboardSummary(period);
  const summary = summaryQuery.data;
  const creditsQuery = useCreditsSummary();
  const creditsSummary = creditsQuery.data;
  const salesQuery = useSalesChart(salesRange.start, salesRange.end);
  const salesChart = salesQuery.data;
  const apAlertsQuery = useAPAlerts(3);
  const apAlerts = apAlertsQuery.data;
  const exchangeQuery = useExchangeRate(exchangeDays);
  const exchangeRateData = exchangeQuery.data;
  const { data: categorySales } = useCategorySales(chartRange.start, chartRange.end);
  const topSuppliersQuery = useTopSuppliers(chartRange.start, chartRange.end);
  const topSuppliers = topSuppliersQuery.data;
  const catSalesQuery = useCategorySalesChart(catChartRange.start, catChartRange.end);
  const catSalesChart = catSalesQuery.data;
  const { data: purchaseByCategory } = usePurchaseByCategory(chartRange.start, chartRange.end);
  const financialQuery = useFinancialOverview();
  const financialOverview = financialQuery.data;
  const catPurchaseQuery = useCategoryPurchaseChart(purchaseCatChartRange.start, purchaseCatChartRange.end);
  const catPurchaseChart = catPurchaseQuery.data;
  const { data: allCategoriesData } = useCategories();
  const subcatSalesQuery = useSubcategorySalesChart(subcatSalesParent || null, subcatSalesRange.start, subcatSalesRange.end);
  const subcatSalesChart = subcatSalesQuery.data;
  const subcatPurchaseQuery = useSubcategoryPurchaseChart(subcatPurchaseParent || null, subcatPurchaseRange.start, subcatPurchaseRange.end);
  const subcatPurchaseChart = subcatPurchaseQuery.data;

  const dailySales = salesChart?.dailySales || [];
  const categorySalesData: { name: string; total: number }[] = Array.isArray(categorySales) ? categorySales : [];
  const topSuppliersData: { name: string; total: number; count: number }[] = Array.isArray(topSuppliers) ? topSuppliers : [];
  const catChartData: Record<string, any>[] = catSalesChart?.dailyData || [];
  const allCategories: string[] = catSalesChart?.categories || [];
  const purchaseByCategoryData: { name: string; total: number; count: number }[] = Array.isArray(purchaseByCategory) ? purchaseByCategory : [];
  const catPurchaseChartData: Record<string, any>[] = catPurchaseChart?.dailyData || [];
  const allPurchaseCategories: string[] = catPurchaseChart?.categories || [];
  const activePurchaseCategories = allPurchaseCategories.filter((c) => !disabledPurchaseCats.has(c));
  const purchaseCatTickInterval = catPurchaseChartData.length > 60 ? 6 : catPurchaseChartData.length > 30 ? 4 : 1;

  const parentCategories = (allCategoriesData || []).filter((c: any) => !c.parentId);
  const subcatSalesRaw: Record<string, any>[] = subcatSalesChart?.dailyData || [];
  const allSubcatSales: string[] = subcatSalesChart?.subcategories || [];
  const activeSubcatSales = allSubcatSales.filter((s) => !disabledSubcatSales.has(s));
  const subcatSalesTickInterval = subcatSalesRaw.length > 60 ? 6 : subcatSalesRaw.length > 30 ? 4 : 1;
  const subcatSalesData = subcatSalesRaw.map((row) => ({
    ...row,
    'Total categoría': Math.round(allSubcatSales.reduce((sum, s) => sum + (Number(row[s]) || 0), 0) * 100) / 100,
  }));

  const subcatPurchaseRaw: Record<string, any>[] = subcatPurchaseChart?.dailyData || [];
  const allSubcatPurchase: string[] = subcatPurchaseChart?.subcategories || [];
  const activeSubcatPurchase = allSubcatPurchase.filter((s) => !disabledSubcatPurchase.has(s));
  const subcatPurchaseTickInterval = subcatPurchaseRaw.length > 60 ? 6 : subcatPurchaseRaw.length > 30 ? 4 : 1;
  const subcatPurchaseData = subcatPurchaseRaw.map((row) => ({
    ...row,
    'Total categoría': Math.round(allSubcatPurchase.reduce((sum, s) => sum + (Number(row[s]) || 0), 0) * 100) / 100,
  }));

  const toggleSubcatSales = (s: string) => setDisabledSubcatSales((prev) => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n; });
  const toggleSubcatPurchase = (s: string) => setDisabledSubcatPurchase((prev) => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n; });

  const supplierPieData = useMemo(
    () => topSuppliersData.slice(0, 8).map((s) => ({ name: s.name, value: s.total })),
    [topSuppliersData],
  );

  const activeCategories = useMemo(
    () => allCategories.filter((c) => !disabledCats.has(c)),
    [allCategories, disabledCats],
  );

  const toggleCategory = (cat: string) => {
    setDisabledCats((prev) => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const togglePurchaseCategory = (cat: string) => {
    setDisabledPurchaseCats((prev) => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const periodLabels: Record<string, string> = { daily: 'Hoy', weekly: 'Esta semana', monthly: 'Este mes' };
  const periodHints: Record<string, string> = { daily: 'Movimientos de la caja de hoy', weekly: 'Desde el lunes hasta hoy', monthly: 'Desde el día 1 hasta hoy' };
  const apByCurrency = (apAlerts?.summary as { byCurrency?: { PEN?: { pending: number }; USD?: { pending: number } } } | undefined)?.byCurrency;
  const apDebtLabel = apByCurrency
    ? [money(apByCurrency.PEN?.pending ?? 0), (apByCurrency.USD?.pending ?? 0) > 0 ? usd(apByCurrency.USD?.pending) : ''].filter(Boolean).join(' + ')
    : money(apAlerts?.summary?.totalPending);
  const apNextDue = (ap: AccountPayable) => formatDueDate(ap.dueDate ?? ap.installments?.find(i => i.status === 'PENDING')?.dueDate);

  const salesTickInterval = dailySales.length > 60 ? 6 : dailySales.length > 30 ? 4 : 1;
  const catTickInterval = catChartData.length > 60 ? 6 : catChartData.length > 30 ? 4 : 1;

  const firstName = (user?.fullName || user?.username || '').split(' ')[0];
  // Sellers see the financial blocks only with the "Ver costos y utilidad" permission.
  const isVendedor = user?.role === 'VENDEDOR' && !can(user, 'viewCosts');

  // Tipo de cambio USD/PEN: referencia para leer los saldos en dólares.
  const exchangeCard = (
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
              <DollarSign size={20} className="text-green-600" />
              Tipo de Cambio USD / PEN
            </h2>
            {Array.isArray(exchangeRateData) && exchangeRateData.length > 0 && (() => {
              const last = exchangeRateData[exchangeRateData.length - 1];
              return (
                <p className="text-xs text-gray-400 mt-0.5">
                  Último: <span className="font-semibold text-green-700">S/ {last.venta?.toFixed(3)}</span> venta · <span className="font-semibold text-blue-700">S/ {last.compra?.toFixed(3)}</span> compra
                  <span className="ml-2 text-gray-300">({last.date})</span>
                </p>
              );
            })()}
          </div>
          <div className="flex gap-1">
            {[{ label: '7 días', value: 7 }, { label: '15 días', value: 15 }, { label: '30 días', value: 30 }].map(opt => (
              <button
                key={opt.value}
                onClick={() => setExchangeDays(opt.value)}
                className={`min-h-10 px-3 rounded-lg text-xs font-medium border transition-colors ${exchangeDays === opt.value ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {exchangeQuery.isLoading ? (
          <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">Cargando tipo de cambio...</div>
        ) : exchangeQuery.isError ? (
          <div className="h-[220px] flex items-center justify-center text-center text-gray-400 text-sm"><QueryMessage query={exchangeQuery} /></div>
        ) : !Array.isArray(exchangeRateData) || exchangeRateData.length === 0 ? (
          <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">Sin datos disponibles</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={exchangeRateData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => {
                  const [, m, d] = v.split('-');
                  return `${d}/${m}`;
                }}
                interval={exchangeRateData.length > 20 ? 3 : exchangeRateData.length > 10 ? 1 : 0}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                domain={['auto', 'auto']}
                tickFormatter={(v) => `S/${v.toFixed(3)}`}
                width={70}
              />
              <Tooltip
                formatter={(value: any, name) => [`S/ ${Number(value).toFixed(3)}`, name === 'venta' ? 'Venta' : 'Compra']}
                labelFormatter={(label) => {
                  const [y, m, d] = label.split('-');
                  return `${d}/${m}/${y}`;
                }}
              />
              <Legend formatter={(v) => v === 'venta' ? 'Venta' : 'Compra'} />
              <Line type="monotone" dataKey="venta" stroke="#16a34a" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              <Line type="monotone" dataKey="compra" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
  );

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">
          {greeting()}, {firstName || 'Bienvenido'}
        </h1>
        <p className="text-sm text-gray-500 mt-1">{formatDateLong(new Date())}</p>
      </div>

      {!isVendedor && (<>
      {/* Caja del período */}
      <section aria-label="Caja del período" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-600 to-primary-700 text-white p-5 sm:p-7 shadow-card">
        <div className="absolute -top-8 -right-8 w-48 h-48 bg-white/10 rounded-full" />
        <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-white/5 rounded-full" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="text-xs font-semibold tracking-wider text-primary-100 mb-2 uppercase">
                Ingresos en caja · {periodLabels[period]}
              </div>
              <div className="text-4xl sm:text-5xl font-bold tabular-nums">{summaryQuery.isError ? '—' : money(summary?.totalIncome)}</div>
              <div className="text-xs text-primary-100 mt-2">{periodHints[period]}</div>
            </div>
            <div role="group" aria-label="Período" className="flex gap-1 bg-white/15 backdrop-blur rounded-lg p-1">
              {['daily', 'weekly', 'monthly'].map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={period === p}
                  onClick={() => setPeriod(p)}
                  className={`min-h-10 px-3 rounded-md text-sm font-medium transition-colors ${
                    period === p ? 'bg-white text-primary-700' : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {periodLabels[p]}
                </button>
              ))}
            </div>
          </div>
          {summaryQuery.isError ? (
            <div role="alert" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-white/15 px-4 py-3 text-sm">
              No se pudo cargar el resumen de caja.
              <button type="button" onClick={() => summaryQuery.refetch()} className="min-h-10 rounded-lg bg-white px-3 font-semibold text-primary-700">Reintentar</button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 mt-6 pt-5 border-t border-white/20 max-w-md">
                <div>
                  <div className="text-xs text-primary-100">Egresos de caja</div>
                  <div className="text-xl font-semibold tabular-nums">{money(summary?.totalExpense)}</div>
                </div>
                <div>
                  <div className="text-xs text-primary-100">Flujo neto de caja</div>
                  <div className="text-xl font-semibold tabular-nums">{money(summary?.netCashFlow ?? summary?.netProfit)}</div>
                </div>
              </div>
              <p className="mt-3 text-xs text-primary-100">
                Ingresos menos egresos de caja; no es la utilidad del negocio.
                {(summary?.externalExpense ?? 0) > 0 && ` Además hubo ${money(summary.externalExpense)} en gastos pagados fuera de caja.`}
              </p>
            </>
          )}
        </div>
      </section>

      {/* KPI row: saldos que no salen en la caja */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <KpiCard
          icon={CreditCard}
          label="Créditos por cobrar"
          value={creditsQuery.isError ? 'Sin datos' : money(creditsSummary?.totalPending)}
          sublabel={creditsQuery.isError ? 'No se pudo cargar' : `${creditsSummary?.activeCredits || 0} créditos activos`}
          accent="bg-orange-100 text-orange-600"
        />
        <KpiCard
          icon={FileText}
          label="Deuda proveedores"
          value={apAlertsQuery.isError ? 'Sin datos' : apDebtLabel}
          sublabel={apAlertsQuery.isError ? 'No se pudo cargar' : `${apAlerts?.summary?.count || 0} cuentas activas`}
          accent="bg-purple-100 text-purple-600"
        />
      </div>

      {/* Accounts Payable Alerts: lo urgente va arriba */}
      {((apAlerts?.overdue?.length || 0) > 0 || (apAlerts?.upcoming?.length || 0) > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {(apAlerts?.overdue?.length || 0) > 0 && (
            <div className="bg-white rounded-xl shadow-card border-l-4 border-red-400 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-semibold text-red-700 flex items-center gap-2"><AlertTriangle size={18} /> Pagos Vencidos</h2>
                <button type="button" onClick={() => navigate('/accounts-payable')} className="min-h-10 px-2 text-sm text-primary-600 hover:underline font-medium">Ver todos</button>
              </div>
              <div className="space-y-2">
                {apAlerts!.overdue.slice(0, 5).map((ap: AccountPayable) => (
                  <div key={ap.id} className="flex items-center justify-between text-sm bg-red-50 p-3 rounded-lg">
                    <div>
                      <div className="font-medium text-gray-700">{ap.supplier}</div>
                      <div className="text-xs text-red-500">
                        Vencido: {apNextDue(ap)}
                      </div>
                    </div>
                    <span className="font-bold text-red-600 tabular-nums">{formatAmount(apPendingInCurrency(ap), ap.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {(apAlerts?.upcoming?.length || 0) > 0 && (
            <div className="bg-white rounded-xl shadow-card border-l-4 border-yellow-400 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-semibold text-yellow-700 flex items-center gap-2"><Clock size={18} /> Próximos a Vencer (3 días)</h2>
                <button type="button" onClick={() => navigate('/accounts-payable')} className="min-h-10 px-2 text-sm text-primary-600 hover:underline font-medium">Ver todos</button>
              </div>
              <div className="space-y-2">
                {apAlerts!.upcoming.slice(0, 5).map((ap: AccountPayable) => (
                  <div key={ap.id} className="flex items-center justify-between text-sm bg-yellow-50 p-3 rounded-lg">
                    <div>
                      <div className="font-medium text-gray-700">{ap.supplier}</div>
                      <div className="text-xs text-yellow-600">
                        Vence: {apNextDue(ap)}
                      </div>
                    </div>
                    <span className="font-bold text-yellow-700 tabular-nums">{formatAmount(apPendingInCurrency(ap), ap.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      </>)}

      {/* Quick actions */}
      <div>
        <div className="text-xs font-semibold tracking-wider text-gray-400 uppercase mb-3">
          Acciones rápidas
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {!readOnly && <QuickAction
            icon={ShoppingCart}
            label="Nueva Venta"
            onClick={() => navigate('/pos')}
            accent="bg-primary-100 text-primary-700"
          />}
          {!readOnly && <QuickAction
            icon={Package}
            label="Productos"
            onClick={() => navigate('/products')}
            accent="bg-blue-100 text-blue-600"
          />}
          <QuickAction
            icon={Wallet}
            label="Caja"
            onClick={() => navigate('/cash-register')}
            accent="bg-orange-100 text-orange-600"
          />
          <QuickAction
            icon={BarChart3}
            label="Kardex"
            onClick={() => navigate('/kardex')}
            accent="bg-purple-100 text-purple-600"
          />
        </div>
      </div>

      {!isVendedor && (<>
      {/* Situación financiera + compras por proveedor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Situación financiera: montos de distinta naturaleza no se comparan en una torta */}
        <div className="bg-white rounded-xl shadow-card p-5">
          <h2 className="text-lg font-semibold text-gray-800 mb-1 flex items-center gap-2">
            <BarChart3 size={18} className="text-primary-600" /> Situación financiera
          </h2>
          <p className="text-xs text-gray-400 mb-4">Saldos actuales. Soles y dólares se muestran por separado.</p>
          {financialQuery.isLoading || financialQuery.isError || !financialOverview ? (
            <div className="flex items-center justify-center h-[200px] text-center text-gray-400 text-sm"><QueryMessage query={financialQuery}>Sin datos disponibles</QueryMessage></div>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-primary-50 px-3 py-3">
                  <dt className="text-xs font-medium text-primary-700">Ingresos del mes (caja)</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-gray-900">{money(financialOverview.income)}</dd>
                </div>
                <div className="rounded-xl bg-purple-50 px-3 py-3">
                  <dt className="text-xs font-medium text-purple-700">Por pagar a proveedores</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-gray-900">{money(financialOverview.accountsPayable?.pen)}</dd>
                  {(financialOverview.accountsPayable?.usd ?? 0) > 0 && <dd className="text-sm font-semibold tabular-nums text-gray-700">+ {usd(financialOverview.accountsPayable.usd)}</dd>}
                </div>
                <div className="rounded-xl bg-sky-50 px-3 py-3">
                  <dt className="text-xs font-medium text-sky-700">Valor de stock</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-gray-900">{money(financialOverview.stockValue)}</dd>
                </div>
                <div className="rounded-xl bg-orange-50 px-3 py-3">
                  <dt className="text-xs font-medium text-orange-700">Créditos por cobrar</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-gray-900">{money(financialOverview.credits)}</dd>
                </div>
              </dl>
              {(financialOverview.expiredStockValue ?? 0) > 0 && (
                <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
                  <AlertTriangle size={14} className="text-red-500 flex-shrink-0" />
                  <span className="text-xs text-red-700">
                    Stock vencido con cantidad disponible: <span className="font-bold">{money(financialOverview.expiredStockValue)}</span>
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Torta: Compras por Proveedor */}
        <div className="bg-white rounded-xl shadow-card p-5 relative">
          <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2 mb-1">
            <Truck size={18} className="text-purple-600" /> Compras por Proveedor
          </h2>
          <p className="text-xs text-gray-400 mb-3">Distribución del gasto por proveedor — clic en sector para ver monto exacto</p>
          <div className="flex items-center gap-2 flex-wrap border-t border-gray-100 pt-3 mb-3">
            <DateRangeFilter range={chartRange} onChange={setChartRange} onReset={() => setChartRange(thisMonth())} resetLabel="Este mes" />
          </div>
          {topSuppliersQuery.isLoading || topSuppliersQuery.isError ? (
            <div className="flex items-center justify-center h-[240px] text-center text-gray-400 text-sm"><QueryMessage query={topSuppliersQuery} /></div>
          ) : supplierPieData.length > 0 ? (() => {
            const total = supplierPieData.reduce((s, d) => s + d.value, 0);
            return (
              <>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={supplierPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={95}
                      paddingAngle={3}
                      dataKey="value"
                      onClick={(entry: any, _idx: number, event: any) => setPieDetail({ label: entry.name, pen: entry.value, x: event?.clientX ?? 0, y: event?.clientY ?? 0 })}
                      style={{ cursor: 'pointer' }}
                    >
                      {supplierPieData.map((_, i) => (
                        <Cell key={i} fill={SUPPLIER_COLORS[i % SUPPLIER_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any, name: any) => [`${((Number(value) / total) * 100).toFixed(1)}%`, name]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                  {supplierPieData.map((d, i) => (
                    <div key={d.name} className="flex items-center gap-1.5 text-xs text-gray-600">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: SUPPLIER_COLORS[i % SUPPLIER_COLORS.length] }} />
                      <span className="truncate">{d.name}</span>
                      <span className="ml-auto font-semibold text-gray-700">{((d.value / total) * 100).toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </>
            );
          })() : (
            <div className="flex items-center justify-center h-[240px] text-gray-400 text-sm">Sin datos para el período</div>
          )}
        </div>
      </div>

      {/* Tipo de cambio: justo debajo de la situación financiera, que muestra saldos en dólares */}
      {exchangeCard}

      {/* Ventas chart */}
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Ventas</h2>
          <DateRangeFilter range={salesRange} onChange={setSalesRange} onReset={() => setSalesRange(last30Days())} resetLabel="Últimos 30 días" />
        </div>
        <ChartBox query={salesQuery} empty={dailySales.length === 0} emptyText="Sin ventas en el período" height={280}>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={dailySales}>
            <defs>
              <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#16a34a" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={salesTickInterval} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/${v}`} />
            <Tooltip formatter={(value: any) => [`S/ ${Number(value || 0).toFixed(2)}`, 'Ventas']} />
            <Area type="monotone" dataKey="total" stroke="#16a34a" strokeWidth={2} fill="url(#colorSales)" />
          </AreaChart>
        </ResponsiveContainer>
        </ChartBox>
      </div>

      {/* Ventas por categorías */}
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Ventas por Categorías</h2>
          <DateRangeFilter range={catChartRange} onChange={setCatChartRange} onReset={() => setCatChartRange(thisMonth())} resetLabel="Este mes" />
        </div>

        {allCategories.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {allCategories.map((cat, i) => {
              const color = CHART_COLORS[i % CHART_COLORS.length];
              const enabled = !disabledCats.has(cat);
              return (
                <button
                  key={cat}
                  onClick={() => toggleCategory(cat)}
                  type="button"
                  className="flex min-h-10 items-center gap-1.5 px-3 rounded-full text-xs font-medium border-2 transition-all"
                  style={{
                    backgroundColor: enabled ? color : 'white',
                    borderColor: color,
                    color: enabled ? 'white' : color,
                  }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: enabled ? 'white' : color }} />
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {activeCategories.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={catChartData}>
              <defs>
                {activeCategories.map((cat) => {
                  const colorIdx = allCategories.indexOf(cat) % CHART_COLORS.length;
                  return (
                    <linearGradient key={cat} id={`grad-cat-${colorIdx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS[colorIdx]} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={CHART_COLORS[colorIdx]} stopOpacity={0} />
                    </linearGradient>
                  );
                })}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={catTickInterval} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/${v}`} />
              <Tooltip formatter={(value: any, name: any) => [`S/ ${Number(value || 0).toFixed(2)}`, name]} />
              <Legend />
              {activeCategories.map((cat) => {
                const colorIdx = allCategories.indexOf(cat) % CHART_COLORS.length;
                return (
                  <Area
                    key={cat}
                    type="monotone"
                    dataKey={cat}
                    stroke={CHART_COLORS[colorIdx]}
                    strokeWidth={2}
                    fill={`url(#grad-cat-${colorIdx})`}
                  />
                );
              })}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">
            <QueryMessage query={catSalesQuery}>{allCategories.length === 0 ? 'Sin ventas en el período' : 'Selecciona al menos una categoría'}</QueryMessage>
          </div>
        )}
      </div>

      {/* Compras por Categorías */}
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Compras por Categorías</h2>
          <DateRangeFilter range={purchaseCatChartRange} onChange={setPurchaseCatChartRange} onReset={() => setPurchaseCatChartRange(thisMonth())} resetLabel="Este mes" />
        </div>

        {allPurchaseCategories.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {allPurchaseCategories.map((cat, i) => {
              const color = CHART_COLORS[i % CHART_COLORS.length];
              const enabled = !disabledPurchaseCats.has(cat);
              return (
                <button
                  key={cat}
                  onClick={() => togglePurchaseCategory(cat)}
                  type="button"
                  className="flex min-h-10 items-center gap-1.5 px-3 rounded-full text-xs font-medium border-2 transition-all"
                  style={{
                    backgroundColor: enabled ? color : 'white',
                    borderColor: color,
                    color: enabled ? 'white' : color,
                  }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: enabled ? 'white' : color }} />
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {activePurchaseCategories.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={catPurchaseChartData}>
              <defs>
                {activePurchaseCategories.map((cat) => {
                  const colorIdx = allPurchaseCategories.indexOf(cat) % CHART_COLORS.length;
                  return (
                    <linearGradient key={cat} id={`grad-purch-${colorIdx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS[colorIdx]} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={CHART_COLORS[colorIdx]} stopOpacity={0} />
                    </linearGradient>
                  );
                })}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={purchaseCatTickInterval} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/${v}`} />
              <Tooltip formatter={(value: any, name: any) => [`S/ ${Number(value || 0).toFixed(2)}`, name]} />
              <Legend />
              {activePurchaseCategories.map((cat) => {
                const colorIdx = allPurchaseCategories.indexOf(cat) % CHART_COLORS.length;
                return (
                  <Area
                    key={cat}
                    type="monotone"
                    dataKey={cat}
                    stroke={CHART_COLORS[colorIdx]}
                    strokeWidth={2}
                    fill={`url(#grad-purch-${colorIdx})`}
                  />
                );
              })}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">
            <QueryMessage query={catPurchaseQuery}>{allPurchaseCategories.length === 0 ? 'Sin compras en el período' : 'Selecciona al menos una categoría'}</QueryMessage>
          </div>
        )}
      </div>

      {/* Ventas por Subcategoría */}
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Ventas por Subcategoría</h2>
          <p className="text-xs text-gray-400 mt-0.5">Elige una categoría padre para ver el desglose por subcategorías</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end pb-4 mb-4 border-b border-gray-100">
          <div className="flex flex-col gap-1 w-full sm:w-auto sm:flex-1 sm:max-w-[200px]">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Categoría</span>
            <SelectField
              value={subcatSalesParent}
              onChange={(e) => { setSubcatSalesParent(e.target.value); setDisabledSubcatSales(new Set()); }}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
            >
              <option value="">— Seleccionar —</option>
              {parentCategories.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectField>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Período</span>
            <DateRangeFilter range={subcatSalesRange} onChange={setSubcatSalesRange} onReset={() => setSubcatSalesRange(thisMonth())} resetLabel="Este mes" />
          </div>
        </div>

        {!subcatSalesParent ? (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Selecciona una categoría para ver el gráfico</div>
        ) : subcatSalesQuery.isLoading || subcatSalesQuery.isError ? (
          <div className="flex items-center justify-center h-[300px] text-center text-gray-400 text-sm"><QueryMessage query={subcatSalesQuery} /></div>
        ) : allSubcatSales.length === 0 ? (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Sin subcategorías con ventas en este período</div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-4">
              {allSubcatSales.map((s, i) => {
                const color = CHART_COLORS[i % CHART_COLORS.length];
                const enabled = !disabledSubcatSales.has(s);
                return (
                  <button
                    key={s}
                    onClick={() => toggleSubcatSales(s)}
                    type="button"
                  className="flex min-h-10 items-center gap-1.5 px-3 rounded-full text-xs font-medium border-2 transition-all"
                    style={{ backgroundColor: enabled ? color : 'white', borderColor: color, color: enabled ? 'white' : color }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: enabled ? 'white' : color }} />
                    {s}
                  </button>
                );
              })}
            </div>
            {activeSubcatSales.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={subcatSalesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={subcatSalesTickInterval} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/${v}`} />
                  <Tooltip formatter={(value: any, name: any) => [`S/ ${Number(value || 0).toFixed(2)}`, name]} />
                  <Legend />
                  {activeSubcatSales.map((s) => {
                    const colorIdx = allSubcatSales.indexOf(s) % CHART_COLORS.length;
                    return (
                      <Line
                        key={s}
                        type="monotone"
                        dataKey={s}
                        stroke={CHART_COLORS[colorIdx]}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    );
                  })}
                  <Line
                    type="monotone"
                    dataKey="Total categoría"
                    stroke="#1e293b"
                    strokeWidth={2.5}
                    strokeDasharray="6 3"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Selecciona al menos una subcategoría</div>
            )}
          </>
        )}
      </div>

      {/* Compras por Subcategoría */}
      <div className="bg-white rounded-xl shadow-card p-5">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Compras por Subcategoría</h2>
          <p className="text-xs text-gray-400 mt-0.5">Elige una categoría padre para ver el desglose por subcategorías</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end pb-4 mb-4 border-b border-gray-100">
          <div className="flex flex-col gap-1 w-full sm:w-auto sm:flex-1 sm:max-w-[200px]">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Categoría</span>
            <SelectField
              value={subcatPurchaseParent}
              onChange={(e) => { setSubcatPurchaseParent(e.target.value); setDisabledSubcatPurchase(new Set()); }}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
            >
              <option value="">— Seleccionar —</option>
              {parentCategories.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectField>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Período</span>
            <DateRangeFilter range={subcatPurchaseRange} onChange={setSubcatPurchaseRange} onReset={() => setSubcatPurchaseRange(thisMonth())} resetLabel="Este mes" />
          </div>
        </div>

        {!subcatPurchaseParent ? (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Selecciona una categoría para ver el gráfico</div>
        ) : subcatPurchaseQuery.isLoading || subcatPurchaseQuery.isError ? (
          <div className="flex items-center justify-center h-[300px] text-center text-gray-400 text-sm"><QueryMessage query={subcatPurchaseQuery} /></div>
        ) : allSubcatPurchase.length === 0 ? (
          <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Sin subcategorías con compras en este período</div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-4">
              {allSubcatPurchase.map((s, i) => {
                const color = CHART_COLORS[i % CHART_COLORS.length];
                const enabled = !disabledSubcatPurchase.has(s);
                return (
                  <button
                    key={s}
                    onClick={() => toggleSubcatPurchase(s)}
                    type="button"
                  className="flex min-h-10 items-center gap-1.5 px-3 rounded-full text-xs font-medium border-2 transition-all"
                    style={{ backgroundColor: enabled ? color : 'white', borderColor: color, color: enabled ? 'white' : color }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: enabled ? 'white' : color }} />
                    {s}
                  </button>
                );
              })}
            </div>
            {activeSubcatPurchase.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={subcatPurchaseData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={subcatPurchaseTickInterval} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/${v}`} />
                  <Tooltip formatter={(value: any, name: any) => [`S/ ${Number(value || 0).toFixed(2)}`, name]} />
                  <Legend />
                  {activeSubcatPurchase.map((s) => {
                    const colorIdx = allSubcatPurchase.indexOf(s) % CHART_COLORS.length;
                    return (
                      <Line
                        key={s}
                        type="monotone"
                        dataKey={s}
                        stroke={CHART_COLORS[colorIdx]}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    );
                  })}
                  <Line
                    type="monotone"
                    dataKey="Total categoría"
                    stroke="#1e293b"
                    strokeWidth={2.5}
                    strokeDasharray="6 3"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-gray-400 text-sm">Selecciona al menos una subcategoría</div>
            )}
          </>
        )}
      </div>

      {/* Pie detail popover */}
      {pieDetail && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPieDetail(null)} />
          <div
            className="fixed z-50 bg-white rounded-xl shadow-2xl border border-gray-100 p-4 w-56"
            style={{
              left: Math.min(pieDetail.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 800) - 240),
              top: Math.min(pieDetail.y - 8, (typeof window !== 'undefined' ? window.innerHeight : 600) - 140),
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{pieDetail.label}</span>
              <button type="button" aria-label="Cerrar" className="-mr-2 flex h-10 w-10 items-center justify-center text-gray-300 hover:text-gray-500" onClick={() => setPieDetail(null)}>
                <X size={13} />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-xs text-gray-400">Soles</span>
                <span className="text-xl font-bold text-gray-800">S/ {pieDetail.pen.toFixed(2)}</span>
              </div>
              {pieDetail.usd !== undefined && pieDetail.usd > 0 && (
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-xs text-gray-400">Dólares</span>
                  <span className="text-lg font-bold text-green-700">$ {pieDetail.usd.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      </>)}

      {/* Vendedores no ven la situación financiera: el tipo de cambio va tras los accesos rápidos */}
      {isVendedor && exchangeCard}

    </div>
  );
}

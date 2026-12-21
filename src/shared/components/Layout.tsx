import { useState, useRef, useEffect, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { useAPAlerts } from '../../modules/accounts-payable/hooks/useAccountsPayable';
import { usePriceFloorAlerts } from '../../modules/products/hooks/useProducts';
import {
  Package, ShoppingCart, TrendingUp, TrendingDown, Users, Building2, Layers, ArrowLeftRight,
  LogOut, X, Wallet, CreditCard, BarChart3, FolderTree, Shield,
  ClipboardList, ClipboardCheck, FileText, Bell, AlertTriangle, Clock, ScanLine, Ruler, ScrollText, Receipt, LayoutGrid,
  PackageSearch, Landmark, Truck, GitBranch, ChevronLeft, ChevronRight, Settings, ChevronDown,
} from 'lucide-react';
import type { AccountPayable } from '../types';
import { BranchSelector } from './BranchSelector';
import { BrandLogo } from './BrandLogo';
import { primaryCompanyLogo } from '../branding/companyLogos';
import { useCompanyLogoRevision, useCompanyLogoSync } from '../branding/useCompanyLogos';
import { ConfirmDialog } from './ConfirmDialog';
import { HeaderMenu } from './HeaderMenu';
import { accessRole, canAccessView, effectiveHome, isAccountingReadOnly, roleLabel } from '../utils/accessPolicy';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import { unsavedChangesMessages } from '../hooks/useUnsavedChanges';

const SIDEBAR_KEY = 'agromax.sidebarCollapsed';

type NavItem = { path: string; label: string; icon: any; roles?: string[] };
/** `settings` sections live in the gear menu of the top bar on desktop, so the sidebar fits a laptop screen without scrolling. */
type NavSection = { label: string; items: NavItem[]; settings?: boolean };

/** Mobile bottom bar per effective role. Its height is 4rem + the safe area: fixed page bars sit on top of it. */
const BOTTOM_NAV: Record<string, NavItem[]> = {
  DEFAULT: [
    { path: '/dashboard', label: 'Inicio', icon: BarChart3 },
    { path: '/cash-register', label: 'Caja', icon: Wallet },
    { path: '/pos', label: 'POS', icon: ScanLine },
    { path: '/accounts-payable', label: 'Por Pagar', icon: FileText },
  ],
  VENDEDOR: [
    { path: '/cash-register', label: 'Caja', icon: Wallet },
    { path: '/sales', label: 'Ventas', icon: ShoppingCart },
    { path: '/pos', label: 'POS', icon: ScanLine },
    { path: '/clients', label: 'Clientes', icon: Users },
  ],
  ALMACENERO: [
    { path: '/stock', label: 'Stock', icon: ArrowLeftRight },
    { path: '/kardex', label: 'Kardex', icon: ClipboardList },
    { path: '/products', label: 'Productos', icon: Package },
    { path: '/stock-requests', label: 'Traslados', icon: PackageSearch },
  ],
};

const navSections: NavSection[] = [
  {
    label: 'PRINCIPAL',
    items: [{ path: '/dashboard', label: 'Inicio', icon: BarChart3 }],
  },
  {
    label: 'OPERACIONES',
    items: [
      { path: '/pos', label: 'POS', icon: ScanLine },
      { path: '/quotes', label: 'Cotizaciones', icon: ScrollText },
      { path: '/products', label: 'Productos', icon: Package },
      { path: '/purchases', label: 'Compras', icon: TrendingUp },
      { path: '/purchase-orders', label: 'Órdenes de compra', icon: ClipboardCheck },
      { path: '/despatch-guides', label: 'Guías de remisión', icon: Truck, roles: ['ADMIN'] },
      { path: '/sales', label: 'Ventas', icon: ShoppingCart },
      { path: '/clients', label: 'Clientes', icon: Users },
      { path: '/stock', label: 'Stock', icon: ArrowLeftRight },
      { path: '/stock-requests', label: 'Entre Sucursales', icon: PackageSearch },
      { path: '/kardex', label: 'Kardex', icon: ClipboardList },
    ],
  },
  {
    label: 'FINANZAS',
    items: [
      { path: '/cash-register', label: 'Caja', icon: Wallet },
      { path: '/credits', label: 'Créditos', icon: CreditCard },
      { path: '/accounts-payable', label: 'Cuentas por Pagar', icon: FileText },
      { path: '/billing', label: 'Facturación', icon: Receipt },
      { path: '/invoices', label: 'Documentos de compras', icon: FileText },
    ],
  },
  {
    label: 'CATÁLOGO',
    settings: true,
    items: [
      { path: '/categories', label: 'Categorías', icon: FolderTree },
      { path: '/units', label: 'Unidades de Medida', icon: Ruler },
      { path: '/price-tiers', label: 'Rangos de Precio', icon: Layers, roles: ['ADMIN'] },
    ],
  },
  {
    label: 'CONFIGURACIÓN',
    settings: true,
    items: [
      { path: '/settings', label: 'Configuración', icon: Settings, roles: ['ADMIN'] },
      { path: '/companies', label: 'Empresas', icon: Building2, roles: ['ADMIN'] },
      { path: '/branches', label: 'Sucursales', icon: GitBranch, roles: ['ADMIN'] },
      { path: '/settings/bank-accounts', label: 'Cuentas y billeteras', icon: Landmark, roles: ['ADMIN'] },
      { path: '/users', label: 'Usuarios', icon: Shield, roles: ['ADMIN'] },
    ],
  },
];

export function Layout() {
  const { user, logout, branches, selectedBranch, selectBranch } = useAuth();
  const readOnly = isAccountingReadOnly(user, selectedBranch?.id);
  const viewRole = accessRole(user, selectedBranch?.id);
  const home = effectiveHome(user, selectedBranch?.id);
  const bottomNav = (BOTTOM_NAV[viewRole || ''] || BOTTOM_NAV.DEFAULT).filter(item => canAccessView(viewRole, item.path, user));
  const location = useLocation();
  const navigate = useNavigate();
  const [bellOpen, setBellOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // Desktop sidebar can be folded to icons; the choice is remembered on this device.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1');
  const toggleSidebar = () => setCollapsed(current => { const next = !current; localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0'); return next; });
  useCompanyLogoSync(!!user);
  useCompanyLogoRevision();
  const brand = primaryCompanyLogo();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const bellButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Alerts point to payables and products: only profiles that can open those screens see the bell.
  const showAlerts = canAccessView(viewRole, '/accounts-payable', user);
  const { data: apAlerts } = useAPAlerts(3, showAlerts);
  const { data: priceFloorData } = usePriceFloorAlerts(showAlerts);

  type PriceFloorItem = { id: string; name: string; minSalePrice: number; lowestPrice: number };
  const priceFloorItems: PriceFloorItem[] = priceFloorData?.products ?? [];

  type DayAlertGroup = { dateStr: string; count: number; total: number; isOverdue: boolean };

  const dayAlertGroups = useMemo((): DayAlertGroup[] => {
    if (!apAlerts) return [];
    const byDate: Record<string, DayAlertGroup> = {};
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const maxDate = new Date(today); maxDate.setDate(maxDate.getDate() + 3);

    const processAP = (ap: AccountPayable, isOverdue: boolean) => {
      if (ap.paymentScheduleType === 'INSTALLMENTS') {
        (ap.installments || []).forEach((inst: any) => {
          if (inst.status !== 'PENDING') return;
          const dateStr = inst.dueDate.slice(0, 10);
          const dueDate = new Date(dateStr + 'T00:00:00');
          if (isOverdue && dueDate >= today) return;
          if (!isOverdue && dueDate > maxDate) return;
          if (!byDate[dateStr]) byDate[dateStr] = { dateStr, count: 0, total: 0, isOverdue };
          byDate[dateStr].count++;
          byDate[dateStr].total += inst.amount;
        });
      } else if (ap.dueDate) {
        const dateStr = ap.dueDate.slice(0, 10);
        const dueDate = new Date(dateStr + 'T00:00:00');
        if (isOverdue && dueDate >= today) return;
        if (!isOverdue && dueDate > maxDate) return;
        if (!byDate[dateStr]) byDate[dateStr] = { dateStr, count: 0, total: 0, isOverdue };
        byDate[dateStr].count++;
        byDate[dateStr].total += ap.pendingAmount;
      }
    };

    (apAlerts.overdue || []).forEach((ap: AccountPayable) => processAP(ap, true));
    (apAlerts.upcoming || []).forEach((ap: AccountPayable) => processAP(ap, false));

    return Object.values(byDate).sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  }, [apAlerts]);

  const alertCount = dayAlertGroups.length + priceFloorItems.length;

  const formatAlertDate = (dateStr: string): string => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const date = new Date(dateStr + 'T00:00:00');
    const diffDays = Math.round((date.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return `Vencido · ${date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}`;
    if (diffDays === 0) return 'Hoy';
    if (diffDays === 1) return 'Mañana';
    return `En ${diffDays} días · ${date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}`;
  };

  useEffect(() => {
    if (!bellOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setBellOpen(false);
      bellButtonRef.current?.focus();
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('mousedown', handleClick); document.removeEventListener('keydown', handleKey); };
  }, [bellOpen]);

  useEffect(() => { setMoreOpen(false); setBellOpen(false); }, [location.pathname]);

  useDialogBehavior(moreOpen, sheetRef, { onEscape: () => setMoreOpen(false), focusFirstField: false });

  const requestLogout = () => { setMoreOpen(false); setLogoutOpen(true); };
  // The dialog itself lists any unsaved work (useUnsavedChanges), so confirming it is the explicit discard.
  const confirmLogout = () => {
    setLogoutOpen(false);
    logout();
  };

  const userInitials = (user?.fullName || user?.username || 'U')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const visibleSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => canAccessView(viewRole, item.path, user) && (!item.roles || item.roles.includes(user?.role || ''))),
    }))
    .filter((section) => section.items.length > 0);
  const isActivePath = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/');
  const sidebarSections = visibleSections.filter((section) => !section.settings);
  const settingsSections = visibleSections.filter((section) => section.settings);
  const settingsActive = settingsSections.some((section) => section.items.some((item) => isActivePath(item.path)));
  // Admins get one "Configuración" page with everything; other profiles keep a short menu of what they may open.
  const canOpenSettings = settingsSections.some((section) => section.items.some((item) => item.path === '/settings'));
  const insideSettingsPage = canOpenSettings && settingsActive && location.pathname !== '/settings';
  const bottomPaths = new Set(bottomNav.map((item) => item.path));
  const remainingSections = visibleSections
    .map((section) => ({ ...section, items: section.items.filter((item) => !bottomPaths.has(item.path)) }))
    .filter((section) => section.items.length > 0);
  // The sheet skips what the bottom bar already shows, unless that would leave it empty.
  const sheetSections = remainingSections.length > 0 ? remainingSections : visibleSections;
  const unsavedNotes = logoutOpen ? unsavedChangesMessages() : [];

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Desktop sidebar. Phones and tablets navigate with the bottom bar and the "Más" sheet. */}
      <aside className={`z-30 hidden lg:flex sticky top-0 h-screen flex-shrink-0 flex-col border-r border-gray-200 bg-white transition-[width] duration-200 ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className={`flex h-16 items-center border-b border-gray-100 ${collapsed ? 'justify-center px-2' : 'px-5'}`}>
          <Link to={home} aria-label={`${brand?.name || 'Agromax'} — Inicio`} className="min-w-0">
            {collapsed
              ? (brand
                ? <img src={brand.logo} alt="" draggable={false} className="block h-10 w-10 object-cover object-left" />
                : <BrandLogo variant="icon" decorative className="h-10 w-10 rounded-lg" />)
              : (brand
                ? <img src={brand.logo} alt="" draggable={false} className="block h-11 w-auto max-w-[190px] object-contain" />
                : <BrandLogo variant="compact" decorative className="h-11 w-auto max-w-[190px]" />)}
          </Link>
        </div>
        {/* Small tab on the sidebar edge: folds the menu to icons and back. */}
        <button type="button" onClick={toggleSidebar} aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'} aria-expanded={!collapsed} title={collapsed ? 'Expandir menú' : 'Contraer menú'}
          className="absolute -right-3 top-[52px] flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 shadow-sm transition-colors hover:border-primary-300 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40">
          {collapsed ? <ChevronRight size={14} strokeWidth={2.5} aria-hidden="true" /> : <ChevronLeft size={14} strokeWidth={2.5} aria-hidden="true" />}
        </button>

        <nav aria-label="Navegación principal" className={`flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin py-3 short:py-2 ${collapsed ? 'px-3 space-y-2 tiny:space-y-1.5' : 'px-3 space-y-4 short:space-y-2.5 tiny:space-y-2'}`}>
          {sidebarSections.map((section, sectionIndex) => (
            <div key={section.label}>
              {collapsed
                ? <><span className="sr-only">{section.label}</span>{sectionIndex > 0 && <div aria-hidden="true" className="mx-2 mb-2 tiny:mb-1.5 border-t border-gray-100" />}</>
                : sectionIndex > 0 && <div className="px-3 mb-1.5 short:mb-1 text-[11px] font-semibold tracking-wider text-gray-400">{section.label}</div>}
              <div className="space-y-0.5 short:space-y-0">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = isActivePath(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`flex items-center rounded-lg text-sm font-medium transition-colors ${
                        collapsed ? 'h-9 short:h-8 tiny:h-[30px] justify-center' : 'gap-3 px-3 py-2 short:py-[5px] tiny:py-1'
                      } ${
                        isActive
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <header className="box-content h-16 pt-[env(safe-area-inset-top)] bg-primary-600 flex items-center justify-between gap-3 px-4 lg:px-6">
          <Link to={home} className="lg:hidden flex shrink-0 items-center gap-2" aria-label="Agromax — Inicio">
            {brand
              ? <span className="flex h-9 max-w-[120px] items-center rounded-lg bg-white px-1.5"><img src={brand.logo} alt="" draggable={false} className="block h-7 w-auto max-w-full object-contain" /></span>
              : <><BrandLogo variant="icon" decorative className="h-9 w-9 rounded-lg" /><span className="hidden sm:inline text-sm font-bold text-white">Agromax</span></>}
          </Link>

          <div className="flex min-w-0 flex-1 justify-end items-center gap-2 sm:gap-3">
            <BranchSelector branches={branches} selectedBranch={selectedBranch} onSelect={selectBranch} />

            {showAlerts && <div className="relative shrink-0" ref={bellRef}>
              <button
                ref={bellButtonRef}
                type="button"
                onClick={() => setBellOpen(!bellOpen)}
                aria-label={alertCount > 0 ? `Notificaciones: ${alertCount} pendientes` : 'Notificaciones'}
                aria-haspopup="true"
                aria-expanded={bellOpen}
                className="relative w-10 h-10 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <Bell size={18} aria-hidden="true" />
                {alertCount > 0 && (
                  <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center shadow">
                    {alertCount > 9 ? '9+' : alertCount}
                  </span>
                )}
              </button>
              {bellOpen && (
                <div role="region" aria-label="Notificaciones" className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-card-hover border border-gray-100 z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-gray-50 border-b flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">Notificaciones</span>
                    {alertCount > 0 && (
                      <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-medium">
                        {alertCount}
                      </span>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {alertCount === 0 && (
                      <div className="px-4 py-6 text-center text-sm text-gray-400">
                        Sin alertas pendientes
                      </div>
                    )}
                    {priceFloorItems.length > 0 && (
                      <>
                        <div className="px-4 py-1.5 bg-orange-50 border-b border-orange-100 flex items-center gap-1.5">
                          <TrendingDown size={11} className="text-orange-500" />
                          <span className="text-[10px] font-bold tracking-wider text-orange-600">PRECIO MÍNIMO ALCANZADO</span>
                        </div>
                        {priceFloorItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="block w-full text-left px-4 py-3 border-b border-gray-100 bg-orange-50/60 hover:bg-orange-100 transition-colors"
                            onClick={() => { setBellOpen(false); navigate('/products'); }}>
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-orange-800 truncate">{item.name}</span>
                              <TrendingDown size={13} className="text-orange-500 flex-shrink-0" />
                            </span>
                            <span className="block text-xs text-orange-600 mt-0.5">
                              Precio S/ {item.lowestPrice.toFixed(2)} · Mínimo S/ {item.minSalePrice.toFixed(2)}
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                    {dayAlertGroups.length > 0 && priceFloorItems.length > 0 && (
                      <div className="px-4 py-1.5 bg-gray-50 border-b border-gray-100 flex items-center gap-1.5">
                        <AlertTriangle size={11} className="text-amber-500" />
                        <span className="text-[10px] font-bold tracking-wider text-gray-500">CUENTAS POR PAGAR</span>
                      </div>
                    )}
                    {dayAlertGroups.map((group) => (
                      <button
                        key={group.dateStr}
                        type="button"
                        className={`block w-full text-left px-4 py-3 border-b border-gray-100 transition-colors ${
                          group.isOverdue
                            ? 'bg-red-50/60 hover:bg-red-100'
                            : 'bg-amber-50/60 hover:bg-amber-100'
                        }`}
                        onClick={() => {
                          setBellOpen(false);
                          navigate(`/accounts-payable?date=${group.dateStr}`);
                        }}
                      >
                        <span className="flex items-center justify-between">
                          <span className={`text-sm font-semibold ${group.isOverdue ? 'text-red-700' : 'text-amber-700'}`}>
                            {formatAlertDate(group.dateStr)}
                          </span>
                          <span className={`text-sm font-bold ${group.isOverdue ? 'text-red-600' : 'text-amber-600'}`}>
                            S/ {group.total.toFixed(2)}
                          </span>
                        </span>
                        <span className={`text-xs mt-0.5 flex items-center gap-1 ${group.isOverdue ? 'text-red-500' : 'text-amber-600'}`}>
                          {group.isOverdue ? <AlertTriangle size={10} /> : <Clock size={10} />}
                          {group.count} pago{group.count > 1 ? 's' : ''} pendiente{group.count > 1 ? 's' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                  {alertCount > 0 && (
                    <div className="px-4 py-2 bg-gray-50 border-t flex flex-col gap-1">
                      {priceFloorItems.length > 0 && (
                        <button type="button" onClick={() => { setBellOpen(false); navigate('/products'); }}
                          className="text-xs text-orange-600 hover:text-orange-800 font-medium w-full text-center">
                          Ver productos en precio mínimo
                        </button>
                      )}
                      {dayAlertGroups.length > 0 && (
                        <button type="button" onClick={() => { setBellOpen(false); navigate('/accounts-payable'); }}
                          className="text-xs text-primary-600 hover:text-primary-800 font-medium w-full text-center">
                          Ver calendario de pagos
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>}

            {canOpenSettings ? (
              <Link to="/settings" aria-label="Configuración" title="Configuración" aria-current={location.pathname === '/settings' ? 'page' : undefined}
                className={`hidden lg:flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                  settingsActive ? 'border-white bg-white text-primary-700' : 'border-white/20 bg-white/15 text-white hover:bg-white/25'
                }`}>
                <Settings size={18} aria-hidden="true" />
              </Link>
            ) : settingsSections.length > 0 && (
              <div className="hidden lg:block">
                <HeaderMenu label="Configuración" active={settingsActive} buttonClassName="w-10" button={<Settings size={18} aria-hidden="true" />}>
                  {(close) => (
                    <div className="max-h-[calc(100vh-6rem)] overflow-y-auto py-2">
                      {settingsSections.map((section) => (
                        <div key={section.label} className="px-2 py-1">
                          <div className="px-2 pb-1 text-[11px] font-semibold tracking-wider text-gray-400">{section.label}</div>
                          {section.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = isActivePath(item.path);
                            return (
                              <Link key={item.path} to={item.path} onClick={close} aria-current={isActive ? 'page' : undefined}
                                className={`flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'}`}>
                                <Icon size={17} aria-hidden="true" className={isActive ? 'text-primary-600' : 'text-gray-400'} />
                                {item.label}
                              </Link>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </HeaderMenu>
              </div>
            )}

            <div className="hidden lg:block">
              <HeaderMenu label="Mi cuenta" buttonClassName="gap-2 pl-1 pr-2.5"
                button={<>
                  <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-semibold text-primary-700 ring-1 ring-primary-100">{userInitials}</span>
                  <span className="hidden max-w-[140px] truncate text-sm font-medium xl:block">{user?.fullName || user?.username}</span>
                  <ChevronDown size={15} aria-hidden="true" />
                </>}>
                {(close) => (
                  <>
                    <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
                      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100 font-semibold text-primary-700">{userInitials}</span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-gray-800">{user?.fullName || user?.username}</div>
                        <div className="truncate text-xs text-gray-500">{roleLabel(user?.role)}{selectedBranch ? ` · ${selectedBranch.name}` : ''}</div>
                      </div>
                    </div>
                    <div className="p-2">
                      <button type="button" onClick={() => { close(); requestLogout(); }}
                        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-red-50 hover:text-red-600">
                        <LogOut size={17} aria-hidden="true" /> Cerrar sesión
                      </button>
                    </div>
                  </>
                )}
              </HeaderMenu>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:p-8 overflow-auto min-w-0">
          {readOnly && <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Contabilidad · Solo consulta y descarga</div>}
          {insideSettingsPage && (
            <Link to="/settings" className="mb-3 inline-flex items-center gap-1 rounded-lg px-1 py-1 text-sm font-medium text-primary-700 hover:bg-primary-50">
              <ChevronLeft size={16} aria-hidden="true" /> Configuración
            </Link>
          )}
          <Outlet />
        </main>

        {/* Mobile bottom navigation: h-16 + safe area. Page action bars use bottom-[calc(4rem+env(safe-area-inset-bottom))]. */}
        <nav aria-label="Navegación inferior" className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="flex items-stretch h-16">
            {bottomNav.map(({ path, label, icon: Icon }) => {
              const isActive = path === '/dashboard'
                ? location.pathname === path || location.pathname === '/'
                : isActivePath(path);

              if (path === '/pos') {
                return (
                  <div key={path} className="flex-1 relative flex items-center justify-center">
                    <Link
                      to={path}
                      aria-label="POS"
                      aria-current={isActive ? 'page' : undefined}
                      className={`absolute -top-5 flex flex-col items-center justify-center w-14 h-14 rounded-full ring-4 ring-white transition-all duration-200 active:scale-95 ${
                        isActive
                          ? 'bg-primary-700 shadow-[0_4px_18px_rgba(22,163,74,0.55)]'
                          : 'bg-primary-600 shadow-[0_4px_18px_rgba(8,136,61,0.35)]'
                      }`}
                    >
                      <Icon size={22} strokeWidth={2} className="text-white" aria-hidden="true" />
                      <span className="text-[9px] font-bold text-white mt-0.5 tracking-wide" aria-hidden="true">POS</span>
                    </Link>
                  </div>
                );
              }

              return (
                <Link
                  key={path}
                  to={path}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 pt-1 transition-colors ${
                    isActive ? 'text-primary-600' : 'text-gray-500'
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 inset-x-3 h-0.5 bg-primary-600 rounded-b-full" />
                  )}
                  <div className={`p-1.5 rounded-xl transition-colors ${isActive ? 'bg-primary-50' : ''}`}>
                    <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} aria-hidden="true" />
                  </div>
                  <span className="text-[10px] font-medium leading-none">{label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 pt-1 transition-colors ${
                moreOpen ? 'text-primary-600' : 'text-gray-500'
              }`}
            >
              <div className={`p-1.5 rounded-xl transition-colors ${moreOpen ? 'bg-primary-50' : ''}`}>
                <LayoutGrid size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <span className="text-[10px] font-medium leading-none">Más</span>
            </button>
          </div>
        </nav>

        {/* More — Bottom Sheet. Hidden (invisible) while closed so it never receives focus. */}
        <div
          aria-hidden="true"
          className={`fixed inset-0 bg-black/50 z-50 lg:hidden transition-[opacity,visibility] duration-300 ${
            moreOpen ? 'visible opacity-100' : 'invisible opacity-0 pointer-events-none'
          }`}
          onClick={() => setMoreOpen(false)}
        />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
          tabIndex={-1}
          className={`fixed bottom-0 inset-x-0 z-50 bg-white rounded-t-2xl bottom-sheet flex flex-col lg:hidden focus:outline-none duration-300 ease-out ${
            // Visible at once when opening (so it can take focus); hidden only after the slide-out ends.
            moreOpen ? 'visible translate-y-0 transition-transform' : 'invisible translate-y-full transition-[transform,visibility]'
          }`}
        >
          <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-gray-100">
            <span className="text-base font-bold text-gray-800">Menú</span>
            <button type="button" onClick={() => setMoreOpen(false)} aria-label="Cerrar menú" className="text-gray-500 hover:text-gray-700 p-1 rounded-lg">
              <X size={20} />
            </button>
          </div>
          <div className="overflow-y-auto overscroll-contain flex-1 px-4 py-3 space-y-4">
            {sheetSections.map((section) => (
              <div key={section.label}>
                <div className="mb-2 text-[10px] font-bold tracking-widest text-gray-400">
                  {section.label}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = isActivePath(item.path);
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setMoreOpen(false)}
                        className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl transition-colors text-center ${
                          isActive
                            ? 'bg-primary-50 text-primary-700'
                            : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} aria-hidden="true" />
                        <span className="text-[10px] font-medium leading-tight">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-semibold text-sm flex-shrink-0" aria-hidden="true">
              {userInitials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-800 truncate">{user?.fullName || user?.username}</div>
              <div className="text-xs text-gray-500">{roleLabel(user?.role)}</div>
            </div>
            <button
              type="button"
              onClick={requestLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <LogOut size={15} aria-hidden="true" /> Salir
            </button>
          </div>
        </div>

        <ConfirmDialog
          isOpen={logoutOpen}
          title="¿Cerrar sesión?"
          message={(
            <>
              <p>Tendrás que ingresar tu usuario y contraseña para volver a entrar.</p>
              {unsavedNotes.length > 0 && <p className="mt-2 font-medium text-amber-800">{unsavedNotes.join(' ')}</p>}
            </>
          )}
          confirmLabel="Cerrar sesión"
          onConfirm={confirmLogout}
          onCancel={() => setLogoutOpen(false)}
        />
      </div>
    </div>
  );
}

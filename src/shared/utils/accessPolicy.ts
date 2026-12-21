import { can, type PermissionOverrides } from './permissions';
const SELLER_VIEWS = ['/pos', '/sales', '/quotes', '/clients'];
const ACCOUNTING_VIEWS = [
  /^\/(dashboard|sales|stock|clients|billing|invoices|accounts-payable)\/?$/,
  /^\/purchases(?:\/[a-f\d]{24})?\/?$/i,
  /^\/purchase-orders\/?$/,
  /^\/cash-register(?:\/history)?\/?$/,
  /^\/credits(?:\/client\/[a-f\d]{24})?\/?$/i,
  /^\/kardex(?:\/product\/[a-f\d]{24})?\/?$/i,
  /^\/agreements\/[a-f\d]{24}\/?$/i,
];
/** The warehouse profile manages inventory only; products are read-only for it. */
const WAREHOUSE_VIEWS = [
  /^\/(stock|stock-requests|products)\/?$/,
  /^\/kardex(?:\/product\/[a-f\d]{24})?\/?$/i,
];

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  VENDEDOR: 'Vendedor',
  CONTABILIDAD: 'Contabilidad',
  ALMACENERO: 'Almacenero',
  BRANCH_ADMIN: 'Administrador de sucursal',
  CAJERO: 'Cajero',
};

export function roleLabel(role?: string): string {
  return role ? ROLE_LABELS[role] || role : '';
}

type AccessAccount = { role: string; canTransferStock?: boolean; permissions?: PermissionOverrides; branchAssignments?: { branchId: string; role: string }[] } | null;
export function canTransferBetweenBranches(user: AccessAccount): boolean {
  return user?.role === 'ADMIN' || (user?.role === 'VENDEDOR' && user.canTransferStock === true);
}
export function isAccountingReadOnly(user: AccessAccount, branchId?: string): boolean {
  return user?.role === 'CONTABILIDAD' || !!user?.branchAssignments?.some(item => item.branchId === branchId && item.role === 'CONTABILIDAD');
}

export function accessRole(user: AccessAccount, branchId?: string): string | undefined {
  return isAccountingReadOnly(user, branchId) ? 'CONTABILIDAD' : user?.role;
}

export function roleHome(role?: string): string {
  if (role === 'VENDEDOR') return '/pos';
  if (role === 'ALMACENERO') return '/stock';
  if (role === 'ADMIN' || role === 'CONTABILIDAD') return '/dashboard';
  return '/';
}

/** Home for the role the account actually has in the selected branch. */
export function effectiveHome(user: AccessAccount, branchId?: string): string {
  return roleHome(accessRole(user, branchId));
}

/** Unknown roles are denied every view. */
export function canAccessView(role: string | undefined, pathname: string, user: AccessAccount = null): boolean {
  if (!role) return false;
  if (role === 'ADMIN') return true;
  if (role === 'CONTABILIDAD') return pathname === '/' || ACCOUNTING_VIEWS.some(pattern => pattern.test(pathname));
  if (role === 'ALMACENERO') return pathname === '/' || WAREHOUSE_VIEWS.some(pattern => pattern.test(pathname));
  if (role !== 'VENDEDOR') return false;
  if (canTransferBetweenBranches(user) && /^\/stock-requests\/?$/.test(pathname)) return true;
  if (can(user, 'viewCosts') && /^\/dashboard\/?$/.test(pathname)) return true;
  return pathname === '/' || /^\/cash-register(?:\/history)?\/?$/.test(pathname) || /^\/credits(?:\/client\/[a-f\d]{24})?\/?$/i.test(pathname) || SELLER_VIEWS.some(path => pathname === path || pathname.startsWith(path + '/'));
}

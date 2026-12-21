/**
 * Per-user permissions on top of the role. Mirrors backend/src/domain/permissions.ts: the server enforces them,
 * the interface only hides what would be refused.
 */
export const PERMISSION_KEYS = ['cancelSales', 'changePrices', 'sellOnCredit', 'viewCosts'] as const;
export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type PermissionSet = Record<PermissionKey, boolean>;
export type PermissionOverrides = Partial<Record<PermissionKey, boolean>>;

const NONE: PermissionSet = { cancelSales: false, changePrices: false, sellOnCredit: false, viewCosts: false };
export const ROLE_PERMISSIONS: Record<string, PermissionSet> = {
  ADMIN: { cancelSales: true, changePrices: true, sellOnCredit: true, viewCosts: true },
  VENDEDOR: { ...NONE, sellOnCredit: true },
  CONTABILIDAD: { ...NONE, viewCosts: true },
  ALMACENERO: { ...NONE },
};
export const CONFIGURABLE_ROLES = ['VENDEDOR'];

export const PERMISSION_INFO: Record<PermissionKey, { label: string; description: string; group: string }> = {
  cancelSales: { label: 'Anular ventas', description: 'Anular notas de venta y emitir notas de crédito de su sucursal.', group: 'Ventas' },
  changePrices: { label: 'Cambiar precios y dar descuentos', description: 'Poner otro precio en el POS. Nunca por debajo del precio mínimo del producto.', group: 'Ventas' },
  sellOnCredit: { label: 'Vender al crédito', description: 'Registrar ventas a crédito, abrir cuentas nuevas y recibir abonos iniciales.', group: 'Ventas' },
  viewCosts: { label: 'Ver costos y utilidad', description: 'Ver el inicio con la situación financiera, precios mínimos y reportes.', group: 'Finanzas' },
};

type Account = { role?: string; permissions?: PermissionOverrides | null } | null | undefined;

export function rolePermissions(role?: string): PermissionSet {
  return { ...(ROLE_PERMISSIONS[role || ''] || ROLE_PERMISSIONS.VENDEDOR) };
}

export function effectivePermissions(user: Account): PermissionSet {
  const base = rolePermissions(user?.role);
  if (!CONFIGURABLE_ROLES.includes(user?.role || '')) return base;
  for (const key of PERMISSION_KEYS) {
    const value = user?.permissions?.[key];
    if (typeof value === 'boolean') base[key] = value;
  }
  return base;
}

export function can(user: Account, key: PermissionKey): boolean {
  return effectivePermissions(user)[key];
}

/** True when the account has permissions that differ from its role. */
export function hasCustomPermissions(user: Account): boolean {
  if (!CONFIGURABLE_ROLES.includes(user?.role || '')) return false;
  const base = rolePermissions(user?.role);
  return PERMISSION_KEYS.some((key) => typeof user?.permissions?.[key] === 'boolean' && user.permissions[key] !== base[key]);
}

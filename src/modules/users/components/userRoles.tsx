import { Calculator, Crown, ShoppingCart, Warehouse } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { roleLabel } from '../../../shared/utils/accessPolicy';
import type { User } from '../../../shared/types';

export const ROLE_LOOK: Record<string, { icon: LucideIcon; chip: string; summary: string; can: string[]; cannot: string[] }> = {
  ADMIN: {
    icon: Crown, chip: 'bg-primary-50 text-primary-800 ring-primary-200',
    summary: 'Acceso total en todas las sucursales.',
    can: ['Todo el sistema y la configuración', 'Anular ventas y cambiar precios', 'Ver costos, compras y finanzas'],
    cannot: [],
  },
  VENDEDOR: {
    icon: ShoppingCart, chip: 'bg-blue-50 text-blue-800 ring-blue-200',
    summary: 'POS, ventas, cotizaciones, clientes y su caja.',
    can: ['Vender en el POS y cobrar', 'Cotizaciones y clientes', 'Vender al crédito (se puede quitar)'],
    cannot: ['Anular ventas, cambiar precios o ver costos, salvo que se los actives', 'Compras, productos y configuración'],
  },
  CONTABILIDAD: {
    icon: Calculator, chip: 'bg-gray-100 text-gray-800 ring-gray-200',
    summary: 'Consulta y descarga, sin modificar nada.',
    can: ['Ver ventas, compras, caja, créditos y facturación', 'Descargar reportes y comprobantes'],
    cannot: ['Registrar, editar o anular'],
  },
  ALMACENERO: {
    icon: Warehouse, chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    summary: 'Stock, kardex y traslados entre sucursales.',
    can: ['Ajustes de stock y kardex', 'Traslados entre sucursales'],
    cannot: ['Ventas, caja, compras, costos y finanzas'],
  },
};

export function RoleChip({ role }: { role: string }) {
  const look = ROLE_LOOK[role] || ROLE_LOOK.VENDEDOR;
  const Icon = look.icon;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${look.chip}`}>
      <Icon size={13} aria-hidden="true" /> {roleLabel(role)}
    </span>
  );
}

export function initials(user: Pick<User, 'fullName' | 'username'>) {
  return (user.fullName || user.username || 'U').split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

const AVATAR_TONES = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-700', 'bg-violet-100 text-violet-700', 'bg-cyan-100 text-cyan-800'];
export function UserAvatar({ user, size = 'md' }: { user: Pick<User, 'fullName' | 'username'>; size?: 'md' | 'lg' }) {
  const tone = AVATAR_TONES[[...(user.username || '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${tone} ${size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm'}`}>{initials(user)}</span>;
}

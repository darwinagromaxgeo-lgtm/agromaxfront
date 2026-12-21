import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Ban, CreditCard, RotateCcw, Tag, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { Button } from '../../../shared/components/Button';
import { CONFIGURABLE_ROLES, effectivePermissions, PERMISSION_INFO, PERMISSION_KEYS, rolePermissions, type PermissionKey } from '../../../shared/utils/permissions';
import { roleLabel } from '../../../shared/utils/accessPolicy';
import type { User } from '../../../shared/types';
import { useSetUserPermissions } from '../hooks/useUsers';
import { RoleChip, UserAvatar } from './userRoles';

type Key = PermissionKey | 'transferStock';
const ICONS: Record<Key, LucideIcon> = { cancelSales: Ban, changePrices: Tag, sellOnCredit: CreditCard, viewCosts: TrendingUp, transferStock: ArrowLeftRight };
const ROWS: { key: Key; label: string; description: string; group: string }[] = [
  ...PERMISSION_KEYS.map((key) => ({ key, ...PERMISSION_INFO[key] })),
  { key: 'transferStock', label: 'Trasladar entre sucursales', description: 'Enviar productos desde sus sucursales asignadas a otra sucursal.', group: 'Inventario' },
];
const GROUPS = ['Ventas', 'Finanzas', 'Inventario'];

/** Per-user permission switches. Only sellers are adjustable; other profiles are shown read-only. */
export function UserPermissionsModal({ user, onClose }: { user: User | null; onClose: () => void }) {
  const save = useSetUserPermissions();
  const configurable = !!user && CONFIGURABLE_ROLES.includes(user.role);
  const defaults = useMemo(() => ({ ...rolePermissions(user?.role), transferStock: user?.role === 'ADMIN' }), [user?.role]);
  const current = useMemo(() => user ? { ...effectivePermissions(user), transferStock: user.role === 'ADMIN' || user.canTransferStock === true } : null, [user]);
  const [draft, setDraft] = useState<Record<Key, boolean> | null>(current);
  useEffect(() => { setDraft(current); }, [current]);

  if (!user || !draft || !current) return null;
  const changed = ROWS.some(({ key }) => draft[key] !== current[key]);
  const differsFromRole = ROWS.some(({ key }) => draft[key] !== defaults[key]);
  const granted = ROWS.filter(({ key }) => draft[key]).length;

  const submit = async () => {
    const permissions = Object.fromEntries(PERMISSION_KEYS.map((key) => [key, draft[key]]));
    try { await save.mutateAsync({ id: user.id, data: { permissions, canTransferStock: draft.transferStock } }); onClose(); }
    catch { /* the hook shows the error */ }
  };

  return (
    <Modal isOpen onClose={onClose} title="Permisos" size="lg" closeDisabled={save.isPending}
      footer={configurable ? (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button type="button" variant="ghost" icon={RotateCcw} disabled={!differsFromRole || save.isPending} onClick={() => setDraft({ ...defaults })}>Restablecer rol</Button>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={!changed || save.isPending} onClick={() => setDraft(current)}>Descartar</Button>
            <Button type="button" disabled={!changed} loading={save.isPending} loadingText="Guardando…" onClick={submit}>Guardar cambios</Button>
          </div>
        </div>
      ) : <Button type="button" variant="secondary" fullWidth onClick={onClose}>Cerrar</Button>}>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <UserAvatar user={user} size="lg" />
            <div>
              <div className="font-semibold text-gray-900">{user.fullName}</div>
              <div className="mt-1"><RoleChip role={user.role} /></div>
            </div>
          </div>
          <div className="sm:w-44">
            <div className="text-sm text-gray-600"><strong className="text-gray-900">{granted}</strong> de {ROWS.length} permisos</div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${(granted / ROWS.length) * 100}%` }} /></div>
          </div>
        </div>

        {!configurable && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
            {user.role === 'ADMIN' ? 'El administrador tiene todos los permisos.' : `El perfil ${roleLabel(user.role)} es fijo.`} Solo se ajustan los permisos de los vendedores.
          </p>
        )}

        {GROUPS.map((group) => (
          <section key={group} aria-labelledby={`perm-${group}`}>
            <h3 id={`perm-${group}`} className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{group}</h3>
            <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
              {ROWS.filter((row) => row.group === group).map(({ key, label, description }) => {
                const Icon = ICONS[key];
                const on = draft[key];
                const isCustom = configurable && on !== defaults[key];
                return (
                  <label key={key} className={`flex items-start gap-3 px-4 py-3 ${configurable ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
                    <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${on ? 'bg-primary-50 text-primary-700' : 'bg-gray-100 text-gray-400'}`}><Icon size={17} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-800">
                        {label}
                        {isCustom && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Personalizado</span>}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">{description}</span>
                    </span>
                    <span className="relative mt-1 inline-flex shrink-0 items-center">
                      <input type="checkbox" role="switch" className="peer sr-only" checked={on} disabled={!configurable || save.isPending} aria-label={label}
                        onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })} />
                      <span aria-hidden="true" className="h-6 w-11 rounded-full bg-gray-300 transition-colors peer-checked:bg-primary-600 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/40 peer-disabled:opacity-60" />
                      <span aria-hidden="true" className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ))}
        <p className="text-xs text-gray-400">Los cambios se aplican en la siguiente acción del usuario, sin que tenga que volver a ingresar.</p>
      </div>
    </Modal>
  );
}

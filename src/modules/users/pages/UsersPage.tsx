import { SelectField } from '../../../shared/components/SelectField';
import React, { useState } from 'react';
import { useUsers, useCreateUser, useUpdateUser, useChangePassword, useToggleUserStatus } from '../hooks/useUsers';
import { DataTable } from '../../../shared/components/DataTable';
import { Modal } from '../../../shared/components/Modal';
import { Pagination } from '../../../shared/components/Pagination';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Button } from '../../../shared/components/Button';
import { Badge, type BadgeTone } from '../../../shared/components/Badge';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import { roleLabel } from '../../../shared/utils/accessPolicy';
import { Plus, Search, Edit2, Key, Power, Shield, ShieldCheck, BookOpen } from 'lucide-react';
import { effectivePermissions, hasCustomPermissions } from '../../../shared/utils/permissions';
import { UserPermissionsModal } from '../components/UserPermissionsModal';
import { RolesGuideModal } from '../components/RolesGuideModal';
import { RoleChip, UserAvatar } from '../components/userRoles';
import type { User } from '../../../shared/types';
import { userError } from '../utils/userError';
import { useAuth } from '../../../app/providers/AuthProvider';

const ROLE_OPTIONS = [
  { value: 'VENDEDOR', label: 'Vendedor · POS, ventas y clientes' },
  { value: 'CONTABILIDAD', label: 'Contabilidad · consulta y descarga' },
  { value: 'ALMACENERO', label: 'Almacenero · stock, kardex y traslados' },
  { value: 'ADMIN', label: 'Administrador · acceso total' },
];
const ROLE_TONE: Record<string, BadgeTone> = { ADMIN: 'brand', VENDEDOR: 'info', CONTABILIDAD: 'neutral', ALMACENERO: 'warning' };
const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-100 disabled:text-gray-500';
const labelClass = 'mb-1 block text-sm font-medium text-gray-700';

export function UsersPage() {
  const { user: currentUser, branches, selectedBranch } = useAuth();
  const canManageUsers = currentUser?.role === 'ADMIN';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createError, setCreateError] = useState('');
  const [editError, setEditError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [passwordUser, setPasswordUser] = useState<User | null>(null);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [permissionsUser, setPermissionsUser] = useState<User | null>(null);
  const [rolesOpen, setRolesOpen] = useState(false);

  const params: any = { page, limit: 20, search: debouncedSearch };
  if (roleFilter) params.role = roleFilter;
  if (statusFilter) params.isActive = statusFilter;

  const { data, isLoading, isError, refetch } = useUsers(params, canManageUsers);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const changePassword = useChangePassword();
  const toggleStatus = useToggleUserStatus();

  const [createForm, setCreateForm] = useState({ username: '', email: '', password: '', fullName: '', role: 'VENDEDOR', branchIds: [] as string[], canTransferStock: false });
  const [editForm, setEditForm] = useState({ fullName: '', role: '', username: '', email: '', branchIds: [] as string[], canTransferStock: false });
  const [passwordForm, setPasswordForm] = useState({ newPassword: '' });

  const isSelf = (account: User | null) => !!account && !!currentUser && (account.id === currentUser.id || account.username === currentUser.username);

  const openCreate = () => {
    if (!canManageUsers) return;
    setCreateError('');
    setCreateForm({ username: '', email: '', password: '', fullName: '', role: 'VENDEDOR', branchIds: selectedBranch && branches.some(branch => branch.id === selectedBranch.id) ? [selectedBranch.id] : [], canTransferStock: false });
    setShowCreateModal(true);
  };

  const openEdit = (user: User) => {
    setEditError('');
    setEditingUser(user);
    setEditForm({ fullName: user.fullName, role: user.role, username: user.username, email: user.email || '', branchIds: (user.branchAssignments || []).map((assignment) => assignment.branchId), canTransferStock: user.canTransferStock === true });
  };

  const openPassword = (user: User) => {
    setPasswordError('');
    setPasswordUser(user);
    setPasswordForm({ newPassword: '' });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers || createUser.isPending) return;
    setCreateError('');
    if (createForm.role !== 'ADMIN' && !createForm.branchIds.length) { setCreateError('Selecciona al menos una sucursal para el usuario'); return; }
    const payload: any = { username: createForm.username.trim(), password: createForm.password, fullName: createForm.fullName.trim(), role: createForm.role, branchAssignments: createForm.role === 'ADMIN' ? [] : createForm.branchIds.map((branchId) => ({ branchId, role: createForm.role })) };
    if (createForm.email.trim()) payload.email = createForm.email.trim();
    payload.canTransferStock = createForm.role === 'VENDEDOR' && createForm.canTransferStock;
    try {
      await createUser.mutateAsync(payload);
      setShowCreateModal(false);
      setSearch(''); setRoleFilter(''); setStatusFilter(''); setPage(1);
    } catch (error) { setCreateError(userError(error, 'No se pudo crear el usuario')); }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers || !editingUser || updateUser.isPending) return;
    setEditError('');
    if (editForm.role !== 'ADMIN' && !editForm.branchIds.length) { setEditError('Selecciona al menos una sucursal para el usuario'); return; }
    const payload: any = { fullName: editForm.fullName.trim(), role: editForm.role, username: editForm.username.trim(), email: editForm.email.trim(), branchAssignments: editForm.role === 'ADMIN' ? [] : editForm.branchIds.map((branchId) => ({ branchId, role: editForm.role })) };
    payload.canTransferStock = editForm.role === 'VENDEDOR' && editForm.canTransferStock;
    try {
      await updateUser.mutateAsync({ id: editingUser.id, data: payload });
      setEditingUser(null);
    } catch (error) { setEditError(userError(error)); }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordUser || changePassword.isPending) return;
    setPasswordError('');
    try {
      await changePassword.mutateAsync({ id: passwordUser.id, data: passwordForm });
      setPasswordUser(null);
    } catch (error) { setPasswordError(userError(error, 'No se pudo cambiar la contraseña')); }
  };

  const confirmToggle = async () => {
    if (!statusTarget) return;
    try {
      await toggleStatus.mutateAsync(statusTarget.id);
      setStatusTarget(null);
    } catch { /* The hook already shows the error; the dialog stays open to retry or cancel. */ }
  };

  const users: User[] = data?.data || [];
  const total = data?.total || 0;

  const assignedBranches = (account: User) => account.role === 'ADMIN' ? 'Todas las sucursales' : (account.branchAssignments || []).map(assignment => branches.find(branch => branch.id === assignment.branchId)?.name || 'Sucursal no disponible').join(', ') || 'Sin sucursal asignada';
  const roleBadge = (account: User) => <RoleChip role={account.role} />;
  const statusBadge = (account: User) => <Badge tone={account.isActive ? 'success' : 'neutral'} className={account.isActive ? '' : 'ring-1 ring-inset ring-gray-300'}>{account.isActive ? 'Activo' : 'Inactivo'}</Badge>;
  /** Short summary of what the account may do beyond its basic role. */
  const permissionSummary = (account: User) => {
    if (account.role === 'ADMIN') return <span className="text-xs text-gray-500">Todos</span>;
    if (account.role !== 'VENDEDOR') return <span className="text-xs text-gray-400">Según rol</span>;
    const p = effectivePermissions(account);
    const extras = [p.sellOnCredit && 'Crédito', p.cancelSales && 'Anular', p.changePrices && 'Precios', p.viewCosts && 'Costos', account.canTransferStock && 'Traslados'].filter(Boolean) as string[];
    return (
      <button type="button" onClick={() => setPermissionsUser(account)} className="group flex max-w-[15rem] flex-wrap items-center gap-1 text-left" aria-label={`Permisos de ${account.fullName}`}>
        {extras.length ? extras.map((item) => <span key={item} className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 group-hover:bg-primary-50 group-hover:text-primary-800">{item}</span>) : <span className="text-xs text-gray-400">Solo vender al contado</span>}
        {hasCustomPermissions(account) && <span title="Permisos personalizados" className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
      </button>
    );
  };
  const iconButton = 'rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800';

  const columns = [
    { key: 'fullName', header: 'Usuario', render: (item: User) => (
      <div className="flex items-center gap-3">
        <UserAvatar user={item} />
        <div className="min-w-0">
          <div className="font-medium text-gray-800">{item.fullName}{isSelf(item) && <span className="ml-1.5 text-xs font-normal text-gray-400">(tú)</span>}</div>
          <div className="truncate text-xs text-gray-500">@{item.username}{item.email ? ` · ${item.email}` : ''}</div>
        </div>
      </div>
    ) },
    { key: 'role', header: 'Rol', render: roleBadge },
    { key: 'branchAssignments', header: 'Sucursales', wrap: true, className: 'min-w-[9rem]', render: (item: User) => <span className="text-sm text-gray-700">{assignedBranches(item)}</span> },
    { key: 'permissions', header: 'Permisos', wrap: true, render: permissionSummary },
    { key: 'isActive', header: 'Estado', render: statusBadge },
    {
      key: 'actions', header: 'Acciones', headerClassName: 'text-right', className: 'text-right', render: (item: User) => (
        <div className="flex justify-end gap-0.5">
          <button type="button" onClick={() => openEdit(item)} className={iconButton} title="Editar" aria-label={`Editar a ${item.fullName}`}><Edit2 size={16} /></button>
          <button type="button" onClick={() => setPermissionsUser(item)} className={iconButton} title="Permisos" aria-label={`Ver permisos de ${item.fullName}`}><ShieldCheck size={16} /></button>
          <button type="button" onClick={() => openPassword(item)} className={iconButton} title="Cambiar contraseña" aria-label={`Cambiar la contraseña de ${item.fullName}`}><Key size={16} /></button>
          {!isSelf(item) && (
            <button type="button" onClick={() => setStatusTarget(item)} className={`rounded-lg p-2 ${item.isActive ? 'text-red-600 hover:bg-red-50' : 'text-primary-600 hover:bg-primary-50'}`} title={item.isActive ? 'Desactivar' : 'Activar'} aria-label={`${item.isActive ? 'Desactivar' : 'Activar'} a ${item.fullName}`}><Power size={16} /></button>
          )}
        </div>
      ),
    },
  ];

  const mobileCard = (user: User) => (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar user={user} />
          <span className="font-semibold leading-snug text-gray-800">{user.fullName}{isSelf(user) && <span className="ml-1.5 text-xs font-normal text-gray-400">(tú)</span>}</span>
        </div>
        {roleBadge(user)}
      </div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-gray-500">@{user.username}</span>
        {statusBadge(user)}
      </div>
      <p className="mb-2 text-xs text-gray-600">{assignedBranches(user)}</p>
      {user.email && <p className="mb-3 truncate text-xs text-gray-400">{user.email}</p>}
      <div className="mb-3">{permissionSummary(user)}</div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" icon={Edit2} onClick={() => openEdit(user)}>Editar</Button>
        <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={() => setPermissionsUser(user)}>Permisos</Button>
        <Button variant="secondary" size="sm" icon={Key} onClick={() => openPassword(user)}>Contraseña</Button>
        {!isSelf(user) && (
          <Button variant={user.isActive ? 'danger-soft' : 'secondary'} size="sm" icon={Power} onClick={() => setStatusTarget(user)}>
            {user.isActive ? 'Desactivar' : 'Activar'}
          </Button>
        )}
      </div>
    </div>
  );

  if (!canManageUsers) return <p role="alert" className="text-sm text-gray-600">Solo un administrador puede gestionar usuarios.</p>;

  const branchChecklist = (selected: string[], onToggle: (id: string) => void, prefix: string) => (
    <div className="space-y-2">
      {branches.map(branch => (
        <label key={branch.id} htmlFor={`${prefix}-${branch.id}`} className="flex items-center gap-2 text-sm text-gray-700">
          <input id={`${prefix}-${branch.id}`} type="checkbox" aria-label={branch.name} checked={selected.includes(branch.id)} onChange={() => onToggle(branch.id)} />
          {branch.code} · {branch.name}
        </label>
      ))}
      {!branches.length && <p className="text-sm text-amber-800">No hay sucursales disponibles para asignar.</p>}
    </div>
  );
  const editingSelf = isSelf(editingUser);

  return (
    <div>
      <PageHeader
        title="Usuarios"
        subtitle="Accesos, roles y sucursales del personal"
        icon={Shield}
        actions={<><Button variant="secondary" icon={BookOpen} onClick={() => setRolesOpen(true)}>Roles</Button><Button icon={Plus} onClick={openCreate}>Nuevo Usuario</Button></>}
      />

      <div className="mb-4 space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search" placeholder="Buscar por nombre, usuario o email…" value={search} aria-label="Buscar usuarios"
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className={`${field} h-11 bg-white pl-10`}
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div role="radiogroup" aria-label="Filtrar por estado" className="inline-flex rounded-xl border border-gray-200 bg-white p-1">
            {[['', 'Todos'], ['true', 'Activos'], ['false', 'Inactivos']].map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={statusFilter === value} onClick={() => { setStatusFilter(value); setPage(1); }}
                className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold sm:flex-none ${statusFilter === value ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>{label}</button>
            ))}
          </div>
          <SelectField aria-label="Filtrar por rol" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className={`${field} h-11 bg-white sm:w-56`}>
            <option value="">Rol: Todos</option>
            <option value="ADMIN">Administrador</option>
            <option value="VENDEDOR">Vendedor</option>
            <option value="CONTABILIDAD">Contabilidad</option>
            <option value="ALMACENERO">Almacenero</option>
          </SelectField>
          <span className="text-sm text-gray-500 sm:ml-auto" aria-live="polite">{total} {total === 1 ? 'usuario' : 'usuarios'}</span>
        </div>
      </div>

      {isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          No se pudieron cargar los usuarios. <button type="button" className="font-semibold underline" onClick={() => refetch()}>Volver a intentar</button>
        </div>
      ) : (
        <DataTable columns={columns} data={users} isLoading={isLoading} mobileCard={mobileCard} emptyState={<span className="text-sm text-gray-400">Sin usuarios para estos filtros</span>} />
      )}

      <Pagination page={page} totalPages={Math.ceil(total / 20)} onPageChange={setPage} />

      {/* Modal Crear */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Nuevo Usuario"
        closeDisabled={createUser.isPending}
        footer={<Button type="submit" form="user-create-form" fullWidth loading={createUser.isPending} loadingText="Creando…">Crear Usuario</Button>}
      >
        <form id="user-create-form" onSubmit={handleCreate} className="space-y-4">
          {createForm.role !== 'ADMIN' && <fieldset className="rounded-lg border border-gray-200 p-3"><legend className="px-1 text-sm font-medium text-gray-700">Sucursales asignadas *</legend><p className="mb-2 text-xs text-gray-500">El usuario tendrá acceso a las sucursales que marques.</p>{branchChecklist(createForm.branchIds, id => setCreateForm({ ...createForm, branchIds: createForm.branchIds.includes(id) ? createForm.branchIds.filter(item => item !== id) : [...createForm.branchIds, id] }), 'create-branch')}</fieldset>}
          {createError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{createError}</p>}
          <div>
            <label htmlFor="create-fullname" className={labelClass}>Nombre completo</label>
            <input id="create-fullname" aria-label="Nombre completo" minLength={2} value={createForm.fullName} onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })} className={field} required />
          </div>
          <div>
            <label htmlFor="create-username" className={labelClass}>Usuario</label>
            <input id="create-username" aria-label="Usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} value={createForm.username} onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })} className={field} required minLength={3} />
          </div>
          <div>
            <label htmlFor="create-email" className={labelClass}>Email <span className="text-gray-400">(opcional)</span></label>
            <input id="create-email" aria-label="Correo electrónico" type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className={field} />
          </div>
          <div>
            <label htmlFor="create-password" className={labelClass}>Contraseña</label>
            <input id="create-password" aria-label="Contraseña" autoComplete="new-password" type="password" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} className={field} required minLength={6} />
            <p className="mt-1 text-xs text-gray-500">Mínimo 6 caracteres.</p>
          </div>
          <div>
            <label htmlFor="create-role" className={labelClass}>Rol</label>
            <SelectField id="create-role" aria-label="Rol" value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })} className={field}>
              {ROLE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </SelectField>
          </div>
          {createForm.role === 'VENDEDOR' && <label className="flex items-start gap-3 rounded-lg border border-gray-200 p-3 text-sm text-gray-700"><input type="checkbox" aria-label="Permitir transferencias entre sucursales" checked={createForm.canTransferStock} onChange={event => setCreateForm({ ...createForm, canTransferStock: event.target.checked })} className="mt-0.5" /><span><strong>Permitir transferencias entre sucursales</strong><span className="mt-1 block text-xs text-gray-500">Podrá trasladar productos desde sus sucursales asignadas.</span></span></label>}
        </form>
      </Modal>

      {/* Modal Editar */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title="Editar Usuario"
        closeDisabled={updateUser.isPending}
        footer={<Button type="submit" form="user-edit-form" fullWidth loading={updateUser.isPending} loadingText="Guardando…">Guardar cambios</Button>}
      >
        <form id="user-edit-form" onSubmit={handleEdit} className="space-y-4">
          {editError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{editError}</p>}
          <div>
            <label htmlFor="edit-fullname" className={labelClass}>Nombre completo</label>
            <input id="edit-fullname" minLength={2} value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className={field} required />
          </div>
          <div>
            <label htmlFor="edit-username" className={labelClass}>Usuario</label>
            <input id="edit-username" autoCapitalize="none" spellCheck={false} value={editForm.username} onChange={(e) => setEditForm({ ...editForm, username: e.target.value })} className={field} required minLength={3} />
          </div>
          <div>
            <label htmlFor="edit-email" className={labelClass}>Email <span className="text-gray-400">(opcional)</span></label>
            <input id="edit-email" type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className={field} />
          </div>
          {editForm.role !== 'ADMIN' && <fieldset className="rounded-lg border border-gray-200 p-3"><legend className="px-1 text-sm font-medium text-gray-700">Sucursales asignadas *</legend>{branchChecklist(editForm.branchIds, id => setEditForm({ ...editForm, branchIds: editForm.branchIds.includes(id) ? editForm.branchIds.filter(item => item !== id) : [...editForm.branchIds, id] }), 'edit-branch')}</fieldset>}
          <div>
            <label htmlFor="edit-role" className={labelClass}>Rol</label>
            <SelectField id="edit-role" value={editForm.role} disabled={editingSelf} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })} className={field}>
              {ROLE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              {!ROLE_OPTIONS.some(option => option.value === editForm.role) && editForm.role && <option value={editForm.role}>{roleLabel(editForm.role)}</option>}
            </SelectField>
            {editingSelf && <p className="mt-1 text-xs text-gray-500">No puedes cambiar tu propio rol. Pide a otro administrador que lo haga.</p>}
          </div>
          {editForm.role === 'VENDEDOR' && <label className="flex items-start gap-3 rounded-lg border border-gray-200 p-3 text-sm text-gray-700"><input type="checkbox" aria-label="Permitir transferencias entre sucursales" checked={editForm.canTransferStock} onChange={event => setEditForm({ ...editForm, canTransferStock: event.target.checked })} className="mt-0.5" /><span><strong>Permitir transferencias entre sucursales</strong><span className="mt-1 block text-xs text-gray-500">Podrá trasladar productos desde sus sucursales asignadas.</span></span></label>}
        </form>
      </Modal>

      {/* Modal Cambiar contraseña */}
      <Modal
        isOpen={!!passwordUser}
        onClose={() => setPasswordUser(null)}
        title={`Cambiar contraseña · ${passwordUser?.fullName || ''}`}
        closeDisabled={changePassword.isPending}
        footer={<Button type="submit" form="user-password-form" fullWidth loading={changePassword.isPending} loadingText="Cambiando…">Cambiar contraseña</Button>}
      >
        <form id="user-password-form" onSubmit={handlePasswordChange} className="space-y-4">
          {passwordError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{passwordError}</p>}
          <div>
            <label htmlFor="new-password" className={labelClass}>Nueva contraseña</label>
            <input id="new-password" type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ newPassword: e.target.value })} className={field} required minLength={6} />
            <p className="mt-1 text-xs text-gray-500">Mínimo 6 caracteres. Compártela con la persona por un canal seguro.</p>
          </div>
        </form>
      </Modal>

      <UserPermissionsModal user={permissionsUser} onClose={() => setPermissionsUser(null)} />
      <RolesGuideModal open={rolesOpen} onClose={() => setRolesOpen(false)} />

      <ConfirmDialog
        isOpen={!!statusTarget}
        title={statusTarget?.isActive ? 'Desactivar usuario' : 'Activar usuario'}
        message={statusTarget?.isActive
          ? <>¿Deseas desactivar a <strong>{statusTarget?.fullName}</strong>? Ya no podrá ingresar al sistema y sus sesiones abiertas se cerrarán. Su historial se conserva.</>
          : <>¿Deseas activar a <strong>{statusTarget?.fullName}</strong>? Podrá volver a ingresar con su usuario y contraseña.</>}
        confirmLabel={statusTarget?.isActive ? 'Desactivar' : 'Activar'}
        tone={statusTarget?.isActive ? 'danger' : 'primary'}
        loading={toggleStatus.isPending}
        onConfirm={confirmToggle}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}

import { SelectField } from '../../../shared/components/SelectField';
import { useState } from 'react';
import { UbigeoPicker } from '../../../shared/components/UbigeoPicker';
import { Building2, Check, Pencil, Plus, Power } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { useBranches, useCreateBranch, useToggleBranch, useUpdateBranch } from '../hooks/useBranches';
import type { Branch, Company } from '../../../shared/types';

type FormState = { code: string; name: string; address: string; phone: string; billingSeriesCode: string; sunatEstablishmentCode: string; ubigeo: string; companyIds: string[]; defaultCompanyId: string; isMain: boolean };
const emptyForm: FormState = { code: '', name: '', address: '', phone: '', billingSeriesCode: '', sunatEstablishmentCode: '', ubigeo: '', companyIds: [], defaultCompanyId: '', isMain: false };

export function BranchesPage() {
  const { data: branches = [], isLoading, isError, refetch } = useBranches();
  const { data: companiesData } = useCompanies();
  const companies: Company[] = Array.isArray(companiesData) ? companiesData : [];
  const createBranch = useCreateBranch();
  const updateBranch = useUpdateBranch();
  const toggleBranch = useToggleBranch();
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [isOpen, setIsOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Branch | null>(null);
  const saving = createBranch.isPending || updateBranch.isPending;
  const closeForm = () => { if (saving) return; setEditing(null); setForm(emptyForm); setIsOpen(false); };

  const openCreate = () => { setEditing(null); setForm({ ...emptyForm, companyIds: [] }); setIsOpen(true); };
  const openEdit = (branch: Branch) => { setEditing(branch); setForm({ code: branch.code, name: branch.name, address: branch.address || '', phone: branch.phone || '', billingSeriesCode: branch.billingSeriesCode || '', sunatEstablishmentCode: branch.sunatEstablishmentCode || '', ubigeo: branch.ubigeo || '', companyIds: branch.companyIds, defaultCompanyId: branch.defaultCompanyId || '', isMain: branch.isMain }); setIsOpen(true); };
  const toggleCompany = (id: string) => setForm((current) => {
    const companyIds = current.companyIds.includes(id) ? current.companyIds.filter((companyId) => companyId !== id) : [...current.companyIds, id];
    return { ...current, companyIds, defaultCompanyId: companyIds.includes(current.defaultCompanyId) ? current.defaultCompanyId : companyIds[0] || '' };
  });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.companyIds.length) return;
    const data = { ...form, billingSeriesCode: form.billingSeriesCode || undefined, sunatEstablishmentCode: form.sunatEstablishmentCode || undefined, ubigeo: form.ubigeo || undefined };
    try {
      if (editing) await updateBranch.mutateAsync({ id: editing.id, data });
      else await createBranch.mutateAsync(data);
    } catch { return; /* The hook shows the error and the form keeps its values. */ }
    setEditing(null);
    setIsOpen(false);
  };
  const confirmStatus = async () => {
    if (!statusTarget) return;
    try { await toggleBranch.mutateAsync({ id: statusTarget.id, isActive: !statusTarget.isActive }); setStatusTarget(null); }
    catch { /* toast from the hook; keep the dialog open */ }
  };

  const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-100 disabled:text-gray-500';
  return <div>
    <PageHeader title="Sucursales" subtitle="Administra tiendas, empresas fiscales y disponibilidad operativa" icon={Building2} actions={<Button icon={Plus} onClick={openCreate}>Nueva sucursal</Button>} />
    {isLoading ? <div aria-busy="true" className="py-16 text-center text-gray-400">Cargando sucursales…</div>
      : isError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">No se pudieron cargar las sucursales. <button type="button" className="font-semibold underline" onClick={() => refetch()}>Volver a intentar</button></div>
      : branches.length === 0 ? <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">Todavía no hay sucursales registradas.</div>
      : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {branches.map((branch) => <div key={branch.id} className="flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-semibold text-gray-800">{branch.name}</div><div className="font-mono text-xs text-gray-500">{branch.code}</div></div><div className="flex shrink-0 flex-wrap justify-end gap-1">{branch.isMain && <Badge tone="info">Principal</Badge>}<Badge tone={branch.isActive ? 'success' : 'danger'}>{branch.isActive ? 'Activa' : 'Inactiva'}</Badge></div></div>
        <div className="mt-4 flex-1 space-y-1 text-sm text-gray-600"><div>{branch.address || 'Sin dirección'}</div><div>{branch.phone || 'Sin teléfono'}</div>{branch.billingSeriesCode && <div className="font-mono text-xs">Series: FAG{branch.billingSeriesCode} · BAG{branch.billingSeriesCode}</div>}<div className="text-xs text-gray-400">{branch.companyIds.length} {branch.companyIds.length === 1 ? 'empresa fiscal' : 'empresas fiscales'}</div></div>
        <div className="mt-4 flex gap-2 border-t border-gray-100 pt-3"><Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEdit(branch)}>Editar</Button><Button variant={branch.isActive ? 'danger-soft' : 'secondary'} size="sm" icon={Power} onClick={() => setStatusTarget(branch)}>{branch.isActive ? 'Desactivar' : 'Activar'}</Button></div>
      </div>)}
    </div>}
    <Modal isOpen={isOpen} onClose={closeForm} closeDisabled={saving} title={editing ? 'Editar sucursal' : 'Nueva sucursal'} size="lg"
      footer={<div className="space-y-2">{!form.companyIds.length && <p className="text-xs text-amber-700">Marca al menos una empresa fiscal para guardar.</p>}<Button type="submit" form="branch-form" fullWidth disabled={!form.companyIds.length} loading={saving} loadingText="Guardando…">Guardar sucursal</Button></div>}>
      <form id="branch-form" onSubmit={submit} className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-gray-700">Código<input required value={form.code} disabled={!!editing} autoCapitalize="characters" onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className={field} /></label><label className="text-sm font-medium text-gray-700">Nombre<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} /></label></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-gray-700">Dirección<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={field} /></label><label className="text-sm font-medium text-gray-700">Teléfono<input type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} /></label></div><div><label htmlFor="branch-ubigeo" className="text-sm font-medium text-gray-700">Distrito de la dirección</label><UbigeoPicker id="branch-ubigeo" className="mt-1" value={form.ubigeo} onChange={(code) => setForm({ ...form, ubigeo: code })} /><p className="mt-1 text-xs text-gray-500">Se usa como punto de llegada en las guías de remisión.</p></div><div className="rounded-lg border border-gray-200 p-3"><label className="text-sm font-medium text-gray-700">Código de series de facturación<input maxLength={1} pattern="[1-9A-Z]" disabled={!!editing?.billingSeriesCode} value={form.billingSeriesCode} onChange={(e) => setForm({ ...form, billingSeriesCode: e.target.value.toUpperCase() })} placeholder="1, 2 o 3" className={field} /></label><p className="mt-2 text-xs text-gray-500">{form.billingSeriesCode ? `Facturas FAG${form.billingSeriesCode} y boletas BAG${form.billingSeriesCode}.` : "Asigna un código exclusivo antes de habilitar la emisión por sucursal."} Cada serie tiene su propio correlativo automático. Una vez asignado, el código se conserva.</p><label className="mt-3 block text-sm font-medium text-gray-700">Código de establecimiento SUNAT<input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={form.sunatEstablishmentCode} onChange={(e) => setForm({ ...form, sunatEstablishmentCode: e.target.value.replace(/[^0-9]/g, "") })} placeholder="Código registrado en SUNAT" className={field} /></label><p className="mt-1 text-xs text-gray-500">0000 identifica el domicilio fiscal. Para otros locales usa el código de establecimiento anexo registrado en SUNAT.</p></div><fieldset><legend className="mb-2 text-sm font-medium text-gray-700">Empresas fiscales *</legend><div className="space-y-2">{companies.map((company) => <label key={company.id} className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.companyIds.includes(company.id)} onChange={() => toggleCompany(company.id)} /><span>{company.name} · {company.ruc}{company.isActive ? '' : ' · Inactiva'}</span></label>)}</div></fieldset><label className="block text-sm font-medium text-gray-700">Empresa predeterminada<SelectField required value={form.defaultCompanyId} onChange={(e) => setForm({ ...form, defaultCompanyId: e.target.value })} className={field}><option value="">Seleccionar</option>{companies.filter((company) => form.companyIds.includes(company.id)).map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</SelectField></label><label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.isMain} onChange={(e) => setForm({ ...form, isMain: e.target.checked })} /><Check size={15} aria-hidden="true" /> Marcar como sucursal principal</label></form>
    </Modal>
    <ConfirmDialog
      isOpen={!!statusTarget}
      title={statusTarget?.isActive ? 'Desactivar sucursal' : 'Activar sucursal'}
      message={statusTarget?.isActive
        ? <>¿Deseas desactivar <strong>{statusTarget?.name}</strong>? Dejará de aparecer en el selector de sucursales y nadie podrá operar en ella. Su historial se conserva.</>
        : <>¿Deseas activar <strong>{statusTarget?.name}</strong>? Volverá a estar disponible para los usuarios asignados.</>}
      confirmLabel={statusTarget?.isActive ? 'Desactivar' : 'Activar'}
      tone={statusTarget?.isActive ? 'danger' : 'primary'}
      loading={toggleBranch.isPending}
      onConfirm={confirmStatus}
      onCancel={() => setStatusTarget(null)}
    />
  </div>;
}

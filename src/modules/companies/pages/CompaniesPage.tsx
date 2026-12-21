import React, { useState } from 'react';
import { useCompanies, useCreateCompany, useUpdateCompany, useDeleteCompany } from '../hooks/useCompanies';
import { DataTable } from '../../../shared/components/DataTable';
import { Modal } from '../../../shared/components/Modal';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { Plus, Edit2, Building2, Power } from 'lucide-react';
import type { Company } from '../../../shared/types';
import { CompanyLogoField } from '../components/CompanyLogoField';
import { companyLogoUrl } from '../../../shared/branding/useCompanyLogos';

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-100 disabled:text-gray-500';
const labelClass = 'mb-1 block text-sm font-medium text-gray-700';

export function CompaniesPage() {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [statusTarget, setStatusTarget] = useState<Company | null>(null);

  const { data: companies, isLoading, isError, refetch } = useCompanies();
  const createCompany = useCreateCompany();
  const updateCompany = useUpdateCompany();
  const deleteCompany = useDeleteCompany();
  const saving = editing ? updateCompany.isPending : createCompany.isPending;

  const [form, setForm] = useState({ name: '', ruc: '', address: '', phone: '' });

  const openCreate = () => { setEditing(null); setForm({ name: '', ruc: '', address: '', phone: '' }); setShowModal(true); };
  const openEdit = (company: Company) => { setEditing(company); setForm({ name: company.name, ruc: company.ruc, address: company.address || '', phone: company.phone || '' }); setShowModal(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // The RUC identifies the fiscal entity and cannot change once registered.
      if (editing) { const { ruc: _ruc, ...updateData } = form; await updateCompany.mutateAsync({ id: editing.id, data: updateData }); }
      else await createCompany.mutateAsync(form);
      setShowModal(false);
    } catch { /* The hook shows the error; the form keeps its values. */ }
  };

  const confirmStatus = async () => {
    if (!statusTarget) return;
    try {
      if (statusTarget.isActive) await deleteCompany.mutateAsync(statusTarget.id);
      else await updateCompany.mutateAsync({ id: statusTarget.id, data: { isActive: true } });
      setStatusTarget(null);
    } catch { /* toast from the hook */ }
  };

  const list: Company[] = Array.isArray(companies) ? companies : [];
  const statusBadge = (item: Company) => <Badge tone={item.isActive ? 'success' : 'danger'}>{item.isActive ? 'Activa' : 'Inactiva'}</Badge>;
  const actions = (item: Company) => (
    <div className="flex gap-1">
      <button type="button" onClick={() => openEdit(item)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800" title="Editar" aria-label={`Editar ${item.name}`}><Edit2 size={16} /></button>
      <button type="button" onClick={() => setStatusTarget(item)} className={`rounded-lg p-1.5 ${item.isActive ? 'text-red-600 hover:bg-red-50' : 'text-primary-600 hover:bg-primary-50'}`} title={item.isActive ? 'Desactivar' : 'Activar'} aria-label={`${item.isActive ? 'Desactivar' : 'Activar'} ${item.name}`}><Power size={16} /></button>
    </div>
  );

  const columns = [
    { key: 'logo', header: 'Logo', render: (item: Company) => item.logoUpdatedAt
      ? <img src={companyLogoUrl(item.id, item.logoUpdatedAt)} alt="" className="h-8 w-20 object-contain" />
      : <span className="text-xs text-gray-400">—</span> },
    { key: 'name', header: 'Nombre', wrap: true, className: 'min-w-[14rem] font-medium text-gray-800' },
    { key: 'ruc', header: 'RUC', render: (item: Company) => <span className="font-mono text-xs">{item.ruc}</span> },
    { key: 'address', header: 'Dirección', wrap: true, className: 'min-w-[12rem]', render: (item: Company) => item.address || '—' },
    { key: 'phone', header: 'Teléfono', render: (item: Company) => item.phone || '—' },
    { key: 'isActive', header: 'Estado', render: statusBadge },
    { key: 'actions', header: 'Acciones', render: actions },
  ];

  const mobileCard = (company: Company) => (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          {company.logoUpdatedAt && <img src={companyLogoUrl(company.id, company.logoUpdatedAt)} alt="" className="mb-1.5 h-8 max-w-[8rem] object-contain" />}
          <div className="font-semibold text-gray-800">{company.name}</div>
          <span className="font-mono text-xs text-gray-500">RUC {company.ruc}</span>
        </div>
        {statusBadge(company)}
      </div>
      <div className="flex flex-col gap-0.5 text-xs text-gray-500">
        {company.address && <span>{company.address}</span>}
        {company.phone && <span>Tel: {company.phone}</span>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" icon={Edit2} onClick={() => openEdit(company)}>Editar</Button>
        <Button variant={company.isActive ? 'danger-soft' : 'secondary'} size="sm" icon={Power} onClick={() => setStatusTarget(company)}>{company.isActive ? 'Desactivar' : 'Activar'}</Button>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="Empresas" subtitle="Entidades fiscales (RUC) que emiten comprobantes" icon={Building2} actions={<Button icon={Plus} onClick={openCreate}>Nueva Empresa</Button>} />

      {isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          No se pudieron cargar las empresas. <button type="button" className="font-semibold underline" onClick={() => refetch()}>Volver a intentar</button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={list}
          isLoading={isLoading}
          mobileCard={mobileCard}
          emptyState={<div className="text-sm text-gray-400"><Building2 size={32} className="mx-auto mb-2 text-gray-300" aria-hidden="true" />Sin empresas registradas</div>}
        />
      )}

      <ConfirmDialog
        isOpen={!!statusTarget}
        title={statusTarget?.isActive ? 'Desactivar empresa' : 'Activar empresa'}
        message={statusTarget?.isActive
          ? <>¿Deseas desactivar la empresa <strong>{statusTarget?.name}</strong>? Ya no aparecerá en listados ni en nuevas operaciones, pero su historial se mantiene intacto.</>
          : <>¿Deseas activar la empresa <strong>{statusTarget?.name}</strong>? Volverá a estar disponible para nuevas operaciones.</>}
        confirmLabel={statusTarget?.isActive ? 'Desactivar' : 'Activar'}
        tone={statusTarget?.isActive ? 'danger' : 'primary'}
        loading={deleteCompany.isPending || (!!statusTarget && !statusTarget.isActive && updateCompany.isPending)}
        onConfirm={confirmStatus}
        onCancel={() => setStatusTarget(null)}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        closeDisabled={saving}
        title={editing ? 'Editar Empresa' : 'Nueva Empresa'}
        footer={<Button type="submit" form="company-form" fullWidth loading={saving} loadingText={editing ? 'Actualizando…' : 'Creando…'}>{editing ? 'Actualizar' : 'Crear'}</Button>}
      >
        <form id="company-form" onSubmit={handleSubmit} className="space-y-4">
          <div><label htmlFor="company-name" className={labelClass}>Nombre</label><input id="company-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} required /></div>
          <div>
            <label htmlFor="company-ruc" className={labelClass}>RUC (11 dígitos)</label>
            <input id="company-ruc" inputMode="numeric" value={form.ruc} disabled={!!editing} onChange={(e) => setForm({ ...form, ruc: e.target.value.replace(/\D/g, '') })} className={field} maxLength={11} pattern="\d{11}" required />
            {editing && <p className="mt-1 text-xs text-gray-500">El RUC no se puede modificar. Si cambió, registra una nueva empresa.</p>}
          </div>
          <div><label htmlFor="company-address" className={labelClass}>Dirección</label><input id="company-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={field} /></div>
          <div><label htmlFor="company-phone" className={labelClass}>Teléfono</label><input id="company-phone" type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} /></div>
        </form>
        {/* The logo saves on its own, so it is available once the company exists. */}
        {editing ? <div className="mt-5"><CompanyLogoField company={list.find(company => company.id === editing.id) || editing} /></div>
          : <p className="mt-4 text-xs text-gray-500">Después de crear la empresa podrás subir su logo desde Editar.</p>}
      </Modal>
    </div>
  );
}

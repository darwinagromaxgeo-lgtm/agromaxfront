import React, { useState } from 'react';
import { usePriceTiers, useCreatePriceTier, useUpdatePriceTier, useRemovePriceTier } from '../hooks/usePriceTiers';
import { Badge } from '../../../shared/components/Badge';
import { Button } from '../../../shared/components/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { Modal } from '../../../shared/components/Modal';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Edit2, Plus, Power, Tag, Trash2 } from 'lucide-react';
import type { PriceTier } from '../../../shared/types';
import { purchaseMarkup } from '../utils/purchaseMarkup';

const emptyForm = { name: '', description: '', priority: 0, isActive: true, percentage: '' };
const actionButton = 'inline-flex size-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 lg:size-8';
const neutralAction = 'text-gray-500 hover:bg-gray-100 hover:text-gray-800';

export function PriceTiersPage() {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PriceTier | null>(null);
  const [removing, setRemoving] = useState<PriceTier | null>(null);

  const { data: tiers, isLoading } = usePriceTiers(false);
  const createTier = useCreatePriceTier();
  const updateTier = useUpdatePriceTier();
  const removeTier = useRemovePriceTier();
  const list: PriceTier[] = Array.isArray(tiers) ? tiers : [];
  const active = list.filter(tier => tier.isActive);
  const percentFor = (tier: PriceTier) => purchaseMarkup(tier, active.findIndex(item => item.id === tier.id));

  const [form, setForm] = useState(emptyForm);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setShowModal(true); };
  const openEdit = (tier: PriceTier) => {
    setEditing(tier);
    setForm({ name: tier.name, description: tier.description || '', priority: tier.priority, isActive: tier.isActive, percentage: String(percentFor(tier)) });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { percentage, ...fields } = form;
    const data = { ...fields, purchaseMarkupPercent: Number(percentage) };
    try {
      if (editing) await updateTier.mutateAsync({ id: editing.id, data });
      else await createTier.mutateAsync(data);
      setShowModal(false);
    } catch { /* The mutation displays the error. */ }
  };

  const actions = (tier: PriceTier) => {
    const statusLabel = tier.isActive ? 'Inactivar' : 'Reactivar';
    return (
      <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5">
        <button type="button" onClick={() => openEdit(tier)} className={`${actionButton} ${neutralAction}`} title="Editar" aria-label={`Editar ${tier.name}`}>
          <Edit2 size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={updateTier.isPending}
          onClick={() => updateTier.mutate({ id: tier.id, data: { isActive: !tier.isActive } })}
          className={`${actionButton} ${tier.isActive ? neutralAction : 'text-primary-700 hover:bg-primary-50'}`}
          title={statusLabel}
          aria-label={`${statusLabel} ${tier.name}`}
        >
          <Power size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setRemoving(tier)} className={`${actionButton} text-red-600 hover:bg-red-50`} title="Eliminar" aria-label={`Eliminar ${tier.name}`}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    );
  };

  const identity = (tier: PriceTier, showDescription = false) => (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
        <Tag size={16} aria-hidden="true" />
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="font-semibold text-gray-900">{tier.name}</div>
        {showDescription && tier.description && <p className="mt-0.5 text-xs leading-relaxed text-gray-600">{tier.description}</p>}
      </div>
    </div>
  );

  const status = (tier: PriceTier) => (
    <Badge tone={tier.isActive ? 'success' : 'neutral'} className="shrink-0">
      {tier.isActive ? 'Activo' : 'Inactivo'}
    </Badge>
  );

  const margin = (tier: PriceTier) => <Badge tone="info" className="tabular-nums">{percentFor(tier)} %</Badge>;

  const columns = [
    { key: 'name', header: 'Rango de precio', wrap: true, className: 'xl:w-[22%]', render: identity },
    {
      key: 'description', header: 'Descripción', wrap: true, className: 'xl:w-[30%]',
      render: (tier: PriceTier) => <span className="text-gray-600 [overflow-wrap:anywhere]">{tier.description || '—'}</span>,
    },
    { key: 'purchaseMarkupPercent', header: 'Margen en compras', headerClassName: 'xl:whitespace-nowrap', render: margin },
    { key: 'priority', header: 'Prioridad', className: 'tabular-nums' },
    { key: 'isActive', header: 'Estado', render: status },
    { key: 'actions', header: 'Acciones', headerClassName: 'text-right', className: 'w-1', render: actions },
  ];

  const mobileCard = (tier: PriceTier) => (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        {identity(tier, true)}
        {status(tier)}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-100 pt-2">
        <dl className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-600">
          <div className="flex items-center gap-1.5">
            <dt>Margen en compras</dt>
            <dd>{margin(tier)}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>Prioridad</dt>
            <dd className="font-medium tabular-nums text-gray-800">{tier.priority}</dd>
          </div>
        </dl>
        {actions(tier)}
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="Rangos de Precio" icon={Tag} actions={<Button icon={Plus} onClick={openCreate}>Nuevo Rango</Button>} />
      <div className="lg:rounded-xl lg:border lg:border-gray-200 lg:[&_td]:px-2.5 lg:[&_th]:px-2.5 xl:[&_td]:px-5 xl:[&_th]:px-5">
        <DataTable
          columns={columns}
          data={list}
          isLoading={isLoading}
          hoverClass="hover:bg-primary-50/40"
          mobileCard={mobileCard}
          emptyState={<span className="text-sm text-gray-500">Sin rangos de precio</span>}
        />
      </div>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar Rango' : 'Nuevo Rango'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Prioridad</label><input type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: parseInt(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg" /></div>
          <div>
            <label htmlFor="price-tier-purchase-markup" className="block text-sm font-medium text-gray-700 mb-1">Margen por defecto en compras (%)</label>
            <input id="price-tier-purchase-markup" type="number" min="0" step="0.01" required value={form.percentage} onChange={e => setForm({ ...form, percentage: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <p className="mt-1 text-xs text-gray-500">Se aplica sobre el costo de adquisición al agregar una línea de compra.</p>
          </div>
          <div className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="rounded" /><label className="text-sm font-medium text-gray-700">Activo</label></div>
          <button type="submit" disabled={editing ? updateTier.isPending : createTier.isPending} className="w-full py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed">{editing ? (updateTier.isPending ? 'Actualizando...' : 'Actualizar') : (createTier.isPending ? 'Creando...' : 'Crear')}</button>
        </form>
      </Modal>
      <ConfirmDialog
        isOpen={!!removing}
        title="Eliminar rango de precio"
        message={<>Se retirará <strong>{removing?.name}</strong> del catálogo. Los precios y movimientos históricos quedarán registrados.</>}
        confirmLabel="Eliminar rango"
        loading={removeTier.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => { if (removing) removeTier.mutate(removing.id, { onSuccess: () => setRemoving(null) }); }}
      />
    </div>
  );
}

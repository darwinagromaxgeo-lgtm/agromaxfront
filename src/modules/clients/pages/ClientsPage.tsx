import { WriteAccess } from '../../../shared/components/WriteAccess';
import React, { useState } from 'react';
import { useClientsIncludingInactive, useCreateClient, useUpdateClient } from '../hooks/useClients';
import { DataTable } from '../../../shared/components/DataTable';
import { Modal } from '../../../shared/components/Modal';
import { Pagination } from '../../../shared/components/Pagination';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import { useDniLookup, useRucLookup } from '../../../shared/hooks/useLookup';
import { Plus, Search, Edit2, Users, Loader2, Power, Trash2 } from 'lucide-react';
import type { Client } from '../../../shared/types';
import { clientService } from '../services/clientService';
import { ExportClientStatementButton } from '../../credits/components/ExportClientStatementButton';
import toast from 'react-hot-toast';
import { useAuth } from '../../../app/providers/AuthProvider';
import { ClientRemovalDialog, type ClientRemovalMode } from '../components/ClientRemovalDialog';
import { UbigeoPicker, useUbigeos } from '../../../shared/components/UbigeoPicker';

export function ClientsPage() {
  const { selectedBranch, user } = useAuth();
  const canViewCreditStatements = user?.role !== 'VENDEDOR';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [removal, setRemoval] = useState<{ client: Client; mode: ClientRemovalMode } | null>(null);
  const isAdmin = user?.role === 'ADMIN';

  // Incluye inactivos para poder reactivarlos (el POS y las cotizaciones solo listan activos).
  const { data, isLoading } = useClientsIncludingInactive({ page, limit: 20, search: debouncedSearch });
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const dniLookup = useDniLookup();
  const rucLookup = useRucLookup();

  const [docType, setDocType] = useState<'DNI' | 'RUC'>('DNI');
  const emptyForm = { name: '', documentNumber: '', phone: '', email: '', address: '', ubigeo: '', hamlet: '', creditLimit: '', isActive: true };
  const [form, setForm] = useState(emptyForm);
  const ubigeos = useUbigeos();
  const placeOf = (client: Client) => {
    const row = client.ubigeo ? ubigeos.find((item) => item[0] === client.ubigeo) : undefined;
    return [client.hamlet, row && `${row[3]} · ${row[2]}`].filter(Boolean).join(' · ');
  };
  const [lookupLoading, setLookupLoading] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setDocType('DNI');
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (client: Client) => {
    setEditing(client);
    const dn = client.documentNumber || '';
    setDocType(dn.length === 11 ? 'RUC' : 'DNI');
    setForm({ name: client.name, documentNumber: dn, phone: client.phone || '', email: client.email || '', address: client.address || '', ubigeo: client.ubigeo || '', hamlet: client.hamlet || '', creditLimit: client.creditLimit ? String(client.creditLimit) : '', isActive: client.isActive !== false });
    setShowModal(true);
  };

  const handleLookup = async () => {
    const numero = form.documentNumber.trim();
    if (docType === 'DNI' && numero.length !== 8) { toast.error('El DNI debe tener 8 dígitos'); return; }
    if (docType === 'RUC' && numero.length !== 11) { toast.error('El RUC debe tener 11 dígitos'); return; }

    setLookupLoading(true);
    try {
      // First check local DB
      const allClients = await clientService.getAllIncludingInactive({ search: numero, limit: 10 });
      const localMatch = (allClients?.data || allClients || []).find?.((c: Client) => c.documentNumber === numero);
      if (localMatch && localMatch.id !== editing?.id) {
        if (editing) {
          toast.error(`Ese documento ya pertenece a ${localMatch.name}`);
        } else {
          // Ya existe: se pasa a editar ese cliente en lugar de intentar crearlo otra vez.
          openEdit(localMatch);
          toast.success(localMatch.isActive === false ? 'Cliente encontrado (inactivo). Puedes reactivarlo y actualizar sus datos' : 'Cliente encontrado en el sistema. Puedes actualizar sus datos');
        }
        setLookupLoading(false);
        return;
      }

      // Then try Decolecta
      if (docType === 'DNI') {
        const result = await dniLookup.mutateAsync(numero);
        const fullName = `${result.apellidoPaterno} ${result.apellidoMaterno}, ${result.nombre}`;
        setForm(prev => ({ ...prev, name: fullName }));
        toast.success('Datos encontrados en RENIEC');
      } else {
        const result = await rucLookup.mutateAsync(numero);
        // SUNAT también trae el distrito del domicilio fiscal.
        setForm(prev => ({ ...prev, name: result.razonSocial, address: result.direccion || prev.address, ubigeo: result.ubigeo || prev.ubigeo }));
        toast.success('Datos encontrados en SUNAT');
      }
    } catch {
      // Error already handled by hook toast
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { isActive, creditLimit: limitText, ...fields } = form;
    const trimmed = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]));
    const creditLimit = Math.round((Number(limitText.replace(',', '.')) || 0) * 100) / 100;
    if (creditLimit < 0) { toast.error('El límite de crédito no puede ser negativo'); return; }
    // Solo el administrador asigna el límite; para los demás no se envía.
    const limit = isAdmin ? { creditLimit } : {};
    try {
      // Al editar se envían los campos vacíos para poder borrarlos; al crear se omiten.
      if (editing) await updateClient.mutateAsync({ id: editing.id, data: { ...trimmed, ...limit, isActive } });
      else await createClient.mutateAsync({ ...Object.fromEntries(Object.entries(trimmed).filter(([, value]) => value !== '')), ...(isAdmin && creditLimit > 0 ? { creditLimit } : {}) });
      setShowModal(false);
    } catch { /* el hook ya muestra el error */ }
  };

  // Reactivar no necesita revisión; inactivar y eliminar pasan por el diálogo que revisa la deuda.
  const toggleActive = (client: Client) => {
    if (client.isActive === false) updateClient.mutate({ id: client.id, data: { isActive: true } });
    else setRemoval({ client, mode: 'deactivate' });
  };

  const clients = data?.data || [];
  const total = data?.total || 0;

  const columns = [
    { key: 'name', header: 'Nombre', render: (item: Client) => <div className="whitespace-normal break-words max-w-[18rem]">{item.name}{placeOf(item) && <div className="text-xs text-gray-500">{placeOf(item)}</div>}{item.creditLimit ? <div className="mt-0.5 text-xs font-medium text-orange-700">Límite de crédito S/ {item.creditLimit.toFixed(2)}</div> : null}</div> },
    { key: 'documentNumber', header: 'DNI/RUC' },
    { key: 'phone', header: 'Teléfono' },
    { key: 'email', header: 'Email', render: (item: Client) => <div className="whitespace-normal break-all max-w-[14rem]">{item.email}</div> },
    { key: 'isActive', header: 'Estado', render: (item: Client) => <span className={`px-2 py-1 rounded-full text-xs ${item.isActive ? 'bg-primary-100 text-primary-800' : 'bg-red-100 text-red-800'}`}>{item.isActive ? 'Activo' : 'Inactivo'}</span> },
    { key: 'actions', header: 'Acciones', render: (item: Client) => (
      <div className="flex items-center gap-2">
        {canViewCreditStatements && <ExportClientStatementButton client={item} variant="icon" />}
        <WriteAccess>
          <button onClick={() => openEdit(item)} className="p-1.5 text-blue-600 hover:text-blue-800 rounded hover:bg-blue-50" title="Editar" aria-label={`Editar ${item.name}`}><Edit2 size={16} /></button>
          <button onClick={() => toggleActive(item)} disabled={updateClient.isPending} className={`p-1.5 rounded disabled:opacity-50 ${item.isActive ? 'text-amber-600 hover:bg-amber-50' : 'text-primary-600 hover:bg-primary-50'}`} title={item.isActive ? 'Inactivar' : 'Reactivar'} aria-label={`${item.isActive ? 'Inactivar' : 'Reactivar'} a ${item.name}`}><Power size={16} /></button>
          {isAdmin && <button onClick={() => setRemoval({ client: item, mode: 'delete' })} className="p-1.5 text-red-600 hover:text-red-800 rounded hover:bg-red-50" title="Eliminar" aria-label={`Eliminar a ${item.name}`}><Trash2 size={16} /></button>}
        </WriteAccess>
      </div>
    )},
  ];

  const isValidDoc = docType === 'DNI' ? form.documentNumber.length === 8 : form.documentNumber.length === 11;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><Users size={24} /> Clientes</h1>
          <p className="mt-1 text-sm text-gray-500">
            Cartera de <span className="font-medium text-gray-700">{selectedBranch?.name || 'la sucursal activa'}</span>
          </p>
        </div>
        <WriteAccess><button onClick={openCreate} className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"><Plus size={18} /> Nuevo Cliente</button></WriteAccess>
      </div>
      <div className="mb-4 relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="text" placeholder="Buscar clientes..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500" />
      </div>

      {/* ── Mobile cards ── */}
      <div className="lg:hidden space-y-2">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400 text-sm">Cargando...</div>
        ) : clients.length === 0 ? (
          <div className="py-16 text-center"><Users size={36} className="mx-auto mb-2 text-gray-200" /><p className="text-sm text-gray-400">Sin clientes</p></div>
        ) : clients.map((client: Client) => (
          <div key={client.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <span className="font-semibold text-gray-800 leading-snug">{client.name}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${client.isActive ? 'bg-primary-100 text-primary-800' : 'bg-red-100 text-red-800'}`}>
                {client.isActive ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            {client.documentNumber && (
              <div className="text-xs text-gray-500 mb-1">
                {client.documentNumber.length === 11 ? 'RUC' : 'DNI'}: <span className="font-mono font-medium text-gray-700">{client.documentNumber}</span>
              </div>
            )}
            <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500 mb-3">
              {client.phone && <span>Tel: <span className="text-gray-700">{client.phone}</span></span>}
              {client.email && <span className="truncate max-w-[180px]">{client.email}</span>}
              {client.address && <span className="truncate max-w-[200px]">{client.address}</span>}
              {placeOf(client) && <span className="truncate max-w-[220px]">{placeOf(client)}</span>}
              {client.creditLimit ? <span className="font-medium text-orange-700">Límite S/ {client.creditLimit.toFixed(2)}</span> : null}
            </div>
            <div className="flex gap-2">
              {canViewCreditStatements && <ExportClientStatementButton client={client} variant="icon" />}
              <WriteAccess><button onClick={() => openEdit(client)} className="flex items-center justify-center gap-1.5 flex-1 py-2 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                <Edit2 size={13} /> Editar
              </button>
              <button onClick={() => toggleActive(client)} disabled={updateClient.isPending} className={`flex items-center justify-center gap-1.5 flex-1 py-2 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 ${client.isActive ? 'text-amber-700 bg-amber-50 hover:bg-amber-100' : 'text-primary-700 bg-primary-50 hover:bg-primary-100'}`} aria-label={`${client.isActive ? 'Inactivar' : 'Reactivar'} a ${client.name}`}>
                <Power size={13} /> {client.isActive ? 'Inactivar' : 'Reactivar'}
              </button>
              {isAdmin && <button onClick={() => setRemoval({ client, mode: 'delete' })} className="flex items-center justify-center px-3 py-2 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors" title="Eliminar" aria-label={`Eliminar a ${client.name}`}>
                <Trash2 size={13} />
              </button>}
              </WriteAccess>
            </div>
          </div>
        ))}
      </div>

      {/* ── Desktop table ── */}
      <div className="hidden lg:block">
        <DataTable columns={columns} data={clients} isLoading={isLoading} />
      </div>

      <ClientRemovalDialog client={removal?.client ?? null} mode={removal?.mode ?? 'deactivate'} onClose={() => setRemoval(null)} />
      <Pagination page={page} totalPages={Math.ceil(total / 20)} onPageChange={setPage} />
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar Cliente' : 'Nuevo Cliente'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Document type selector + number + search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de Documento</label>
            <div className="flex gap-2 mb-2">
              <button type="button" onClick={() => { setDocType('DNI'); setForm(prev => ({ ...prev, documentNumber: '' })); }}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium border-2 transition ${docType === 'DNI' ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
                DNI
              </button>
              <button type="button" onClick={() => { setDocType('RUC'); setForm(prev => ({ ...prev, documentNumber: '' })); }}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium border-2 transition ${docType === 'RUC' ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
                RUC
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={form.documentNumber}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setForm({ ...form, documentNumber: v.slice(0, docType === 'DNI' ? 8 : 11) }); }}
                className="flex-1 px-3 py-2 border rounded-lg"
                placeholder={docType === 'DNI' ? '8 dígitos' : '11 dígitos'}
                maxLength={docType === 'DNI' ? 8 : 11}
              />
              <button
                type="button"
                onClick={handleLookup}
                disabled={!isValidDoc || lookupLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
              >
                {lookupLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                Buscar
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
          </div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Dirección</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label htmlFor="client-ubigeo" className="block text-sm font-medium text-gray-700 mb-1">Distrito</label><UbigeoPicker id="client-ubigeo" value={form.ubigeo} onChange={(code) => setForm({ ...form, ubigeo: code })} placeholder="Busca el distrito" /></div>
            <div><label htmlFor="client-hamlet" className="block text-sm font-medium text-gray-700 mb-1">Caserío / centro poblado</label><input id="client-hamlet" value={form.hamlet} onChange={(e) => setForm({ ...form, hamlet: e.target.value })} maxLength={120} placeholder="Opcional" className="w-full px-3 py-2 border rounded-lg" /></div>
          </div>
          <div>
            <label htmlFor="client-credit-limit" className="block text-sm font-medium text-gray-700 mb-1">Límite de crédito (S/)</label>
            <input id="client-credit-limit" type="number" inputMode="decimal" min="0" step="0.01" value={form.creditLimit} disabled={!isAdmin} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} placeholder="Sin límite" className="w-full px-3 py-2 border rounded-lg disabled:bg-gray-50 disabled:text-gray-500" />
            <p className="mt-1 text-xs text-gray-500">{isAdmin ? 'Deuda máxima que puede tener. Vacío o 0 = sin límite. El POS no deja vender al crédito por encima.' : 'Solo un administrador puede cambiar el límite de crédito.'}</p>
          </div>
          {editing && (
            <label className="flex items-start gap-3 rounded-lg border border-gray-200 p-3">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="mt-0.5 h-4 w-4 accent-primary-600" />
              <span>
                <span className="block text-sm font-medium text-gray-800">Cliente activo</span>
                <span className="block text-xs text-gray-500">Los clientes inactivos no aparecen en el POS ni en las cotizaciones.</span>
              </span>
            </label>
          )}
          <button type="submit" disabled={editing ? updateClient.isPending : createClient.isPending} className="w-full py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed">{editing ? (updateClient.isPending ? 'Actualizando...' : 'Actualizar') : (createClient.isPending ? 'Creando...' : 'Crear')}</button>
        </form>
      </Modal>
    </div>
  );
}

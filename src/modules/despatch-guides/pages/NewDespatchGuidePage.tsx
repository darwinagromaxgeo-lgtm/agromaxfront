import { SelectField } from '../../../shared/components/SelectField';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Loader2, Plus, Search, Trash2, Truck } from 'lucide-react';
import { UbigeoPicker } from '../../../shared/components/UbigeoPicker';
import { lookupService, type RucResult } from '../../../shared/services/lookupService';
import { despatchGuideService, despatchStates, type DespatchItem } from '../services/despatchGuideService';

const errorMessage = (error: any) => { const message = error?.response?.data?.message; return Array.isArray(message) ? message[0] : message || error?.message || 'No se pudo emitir la guía'; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
const input = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:ring-2 focus:ring-primary-200';
const label = 'mb-1 block text-xs font-medium text-gray-600';
const upper = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const emptyDriver = { documentType: '1', documentNumber: '', firstName: '', lastName: '', license: '' };

export function NewDespatchGuidePage() {
  const { id = '' } = useParams();
  const guidesUrl = `/despatch-guides?purchaseId=${id}`;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const preparation = useQuery({ queryKey: ['despatch-guide-purchase', id], queryFn: () => despatchGuideService.prepare(id), enabled: !!id });
  const [items, setItems] = useState<DespatchItem[]>([]);
  const [form, setForm] = useState({ transferDate: today(), carrierDeliveryDate: today(), grossWeight: '', weightUnit: 'KGM', packages: '', departureUbigeo: '', departureAddress: '', arrivalUbigeo: '', arrivalAddress: '', transportMode: '01', lightVehicle: false, carrierRuc: '', carrierName: '', carrierMtc: '', vehiclePlate: '', observation: '' });
  const [drivers, setDrivers] = useState([{ ...emptyDriver }]);
  const set = (change: Partial<typeof form>) => setForm(previous => ({ ...previous, ...change }));
  const privateTransport = form.transportMode === '02';
  const startDateRequired = privateTransport || !!form.vehiclePlate;
  const [fiscal, setFiscal] = useState<RucResult | null>(null);
  const [carrierLookup, setCarrierLookup] = useState<{ loading: boolean; result?: RucResult; error?: string }>({ loading: false });

  useEffect(() => {
    if (!preparation.data) return;
    setItems(preparation.data.items);
    setForm(previous => ({ ...previous, departureAddress: previous.departureAddress || preparation.data.purchase.supplierAddress, arrivalAddress: previous.arrivalAddress || preparation.data.status.arrivalAddress, arrivalUbigeo: previous.arrivalUbigeo || preparation.data.status.arrivalUbigeo || '' }));
  }, [preparation.data]);

  // The supplier's fiscal address and district come from SUNAT through the RUC lookup already used elsewhere.
  const supplierRuc = preparation.data?.purchase.supplierRuc || '';
  useEffect(() => {
    if (!/^\d{11}$/.test(supplierRuc)) return;
    let alive = true;
    lookupService.searchByRuc(supplierRuc).then(result => {
      if (!alive) return;
      setFiscal(result);
      setForm(previous => ({ ...previous, departureAddress: previous.departureAddress || result.direccion || '', departureUbigeo: previous.departureUbigeo || result.ubigeo || '' }));
    }).catch(() => { /* the user can still fill the address by hand */ });
    return () => { alive = false; };
  }, [supplierRuc]);

  const searchCarrier = async (ruc = form.carrierRuc) => {
    if (!/^\d{11}$/.test(ruc)) { setCarrierLookup({ loading: false, error: 'El RUC tiene 11 dígitos' }); return; }
    setCarrierLookup({ loading: true });
    try {
      const result = await lookupService.searchByRuc(ruc);
      setCarrierLookup({ loading: false, result });
      if (result.razonSocial) set({ carrierName: result.razonSocial });
    } catch (error) {
      setCarrierLookup({ loading: false, error: errorMessage(error) });
    }
  };
  const carrierWarning = carrierLookup.result && ((carrierLookup.result.estado && carrierLookup.result.estado !== 'ACTIVO') || (carrierLookup.result.condicion && carrierLookup.result.condicion !== 'HABIDO'))
    ? `Este RUC figura como ${[carrierLookup.result.estado, carrierLookup.result.condicion].filter(Boolean).join(' y ')} en SUNAT.` : '';

  const create = useMutation({
    mutationFn: despatchGuideService.create,
    onSuccess: guide => {
      queryClient.invalidateQueries({ queryKey: ['despatch-guides'] });
      queryClient.invalidateQueries({ queryKey: ['despatch-guide-purchase', id] });
      if (guide.status === 'REJECTED') toast.error(guide.sunatDescription || 'La guía fue rechazada');
      else toast.success(`Guía ${guide.number}: ${despatchStates[guide.status].label}`);
      if (guide.pdfBase64 && guide.status !== 'REJECTED') { try { despatchGuideService.download(guide, 'pdf'); } catch { /* available from the list */ } }
      navigate(guidesUrl);
    },
    onError: error => toast.error(errorMessage(error)),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(form.departureUbigeo) || !/^\d{6}$/.test(form.arrivalUbigeo)) { toast.error('Elige el distrito de partida y el de llegada'); return; }
    if (!(Number(form.grossWeight) > 0)) { toast.error('Indica el peso bruto total de la carga'); return; }
    if (items.length === 0 || items.some(item => !item.description.trim() || !(item.quantity > 0))) { toast.error('Revisa la descripción y la cantidad de cada bien'); return; }
    if (!window.confirm(preparation.data?.status.simulation ? '¿Generar la guía en modo de simulación?' : 'Se enviará la guía de remisión a SUNAT. Una guía emitida no se puede editar. ¿Continuar?')) return;
    create.mutate({
      purchaseId: id, grossWeight: Number(form.grossWeight), weightUnit: form.weightUnit,
      ...(startDateRequired ? { transferDate: form.transferDate } : {}),
      ...(!privateTransport ? { carrierDeliveryDate: form.carrierDeliveryDate } : {}),
      ...(form.packages ? { packages: Number(form.packages) } : {}),
      departure: { ubigeo: form.departureUbigeo, address: form.departureAddress.trim() }, arrival: { ubigeo: form.arrivalUbigeo, address: form.arrivalAddress.trim() },
      transportMode: form.transportMode, ...(form.lightVehicle ? { lightVehicle: true } : {}),
      ...(!privateTransport && form.carrierRuc ? { carrier: { ruc: form.carrierRuc, name: form.carrierName.trim(), ...(form.carrierMtc ? { mtc: form.carrierMtc } : {}) } } : {}),
      ...(form.vehiclePlate ? { vehiclePlate: form.vehiclePlate } : {}),
      ...(drivers.some(driver => driver.documentNumber) ? { drivers: drivers.filter(driver => driver.documentNumber).map(driver => ({ ...driver, firstName: driver.firstName.trim(), lastName: driver.lastName.trim() })) } : {}),
      items: items.map(item => ({ ...(item.productId ? { productId: item.productId } : {}), description: item.description.trim(), unit: item.unit, quantity: item.quantity })),
      ...(form.observation.trim() ? { observation: form.observation.trim() } : {}),
    });
  };

  if (preparation.isLoading) return <p className="text-sm text-gray-500">Cargando la compra…</p>;
  if (preparation.error || !preparation.data) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">{errorMessage(preparation.error)} <Link to="/purchases" className="font-bold underline">Volver a Compras</Link></div>;
  const { status, purchase, previous } = preparation.data;
  const needsTransportData = !form.lightVehicle;
  const vehicleRequired = privateTransport ? needsTransportData : !!form.vehiclePlate || drivers.some(driver => driver.documentNumber);

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-start gap-3">
        <Link to={`/purchases/${id}`} className="mt-0.5 rounded-lg p-2 text-gray-600 hover:bg-gray-100" title="Volver a la compra"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Truck size={22} /> Guía de remisión por compra</h1>
          <p className="mt-1 text-sm text-gray-600">{purchase.supplier} · RUC {purchase.supplierRuc || 'sin registrar'}{purchase.document ? ` · Factura ${purchase.document}` : ''}</p>
        </div>
      </div>
      <p role="status" className={`rounded-xl border p-3 text-sm ${status.ready && !status.simulation ? 'border-primary-100 bg-primary-50 text-primary-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>{status.message}{status.series ? ` Serie: ${status.series}.` : ''}</p>
      {previous.length > 0 && <p className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700">Esta compra ya tiene {previous.length === 1 ? 'una guía' : `${previous.length} guías`}: {previous.map(guide => `${guide.number} (${despatchStates[guide.status].label})`).join(', ')}. <Link to={guidesUrl} className="font-semibold text-primary-700 hover:underline">Ver guías de esta compra</Link></p>}

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-bold text-gray-800">Traslado</h2>
        <p className="text-xs text-gray-500">Motivo: Compra. Tu empresa figura como remitente y destinatario; el proveedor queda identificado en la guía.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div><label className={label} htmlFor="guide-weight">Peso bruto total</label><input id="guide-weight" type="number" min="0.001" step="0.001" required value={form.grossWeight} onChange={e => set({ grossWeight: e.target.value })} className={input} /></div>
          <div><label className={label} htmlFor="guide-unit">Unidad de peso</label><SelectField id="guide-unit" value={form.weightUnit} onChange={e => set({ weightUnit: e.target.value })} className={input}><option value="KGM">Kilogramos</option><option value="TNE">Toneladas</option></SelectField></div>
          <div><label className={label} htmlFor="guide-packages">Bultos (opcional)</label><input id="guide-packages" type="number" min="1" step="1" value={form.packages} onChange={e => set({ packages: e.target.value })} className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-gray-100 bg-gray-50 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Partida · almacén del proveedor</p>
            <div><label className={label} htmlFor="guide-from">Dirección</label><input id="guide-from" required maxLength={500} value={form.departureAddress} onChange={e => set({ departureAddress: e.target.value })} className={input} /></div>
            <div><label className={label} htmlFor="guide-from-ubigeo">Distrito</label><UbigeoPicker id="guide-from-ubigeo" required value={form.departureUbigeo} onChange={code => set({ departureUbigeo: code })} /></div>
            {fiscal?.direccion && (form.departureAddress !== fiscal.direccion || (fiscal.ubigeo && form.departureUbigeo !== fiscal.ubigeo)) && <p className="text-xs text-gray-500">Dirección fiscal según SUNAT: {fiscal.direccion}{fiscal.distrito ? ` (${fiscal.distrito})` : ''}. <button type="button" onClick={() => set({ departureAddress: fiscal.direccion, ...(fiscal.ubigeo ? { departureUbigeo: fiscal.ubigeo } : {}) })} className="font-semibold text-primary-700 hover:underline">Usar esta</button></p>}
            {fiscal?.direccion && form.departureAddress === fiscal.direccion && <p className="text-xs text-gray-500">Tomada de SUNAT. Cámbiala si la mercadería sale de otro almacén del proveedor.</p>}
          </div>
          <div className="space-y-2 rounded-lg border border-gray-100 bg-gray-50 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Llegada · tu local</p>
            <div><label className={label} htmlFor="guide-to">Dirección</label><input id="guide-to" required maxLength={500} value={form.arrivalAddress} onChange={e => set({ arrivalAddress: e.target.value })} className={input} /></div>
            <div><label className={label} htmlFor="guide-to-ubigeo">Distrito</label><UbigeoPicker id="guide-to-ubigeo" required value={form.arrivalUbigeo} onChange={code => set({ arrivalUbigeo: code })} /></div>
            {!status.arrivalUbigeo && <p className="text-xs text-gray-500">Guarda el distrito en <Link to="/branches" className="font-semibold text-primary-700 hover:underline">Sucursales</Link> para que se complete solo.</p>}
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-bold text-gray-800">Transporte</h2>
        <div className="flex flex-wrap gap-2">
          {[{ value: '02', text: 'Privado (vehículo propio)' }, { value: '01', text: 'Público (transportista contratado)' }].map(option => <button key={option.value} type="button" aria-pressed={form.transportMode === option.value} onClick={() => set({ transportMode: option.value })} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${form.transportMode === option.value ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white text-gray-600 hover:border-primary-400'}`}>{option.text}</button>)}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!privateTransport && <div><label className={label} htmlFor="guide-delivery-date">Fecha de entrega al transportista</label><input id="guide-delivery-date" type="date" min={today()} required value={form.carrierDeliveryDate} onChange={e => set({ carrierDeliveryDate: e.target.value })} className={input} /></div>}
          {startDateRequired && <div><label className={label} htmlFor="guide-date">Inicio del traslado</label><input id="guide-date" type="date" min={today()} required value={form.transferDate} onChange={e => set({ transferDate: e.target.value })} className={input} /></div>}
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.lightVehicle} onChange={e => set({ lightVehicle: e.target.checked })} /> El traslado es en un vehículo menor (auto, camioneta SUV, moto: categoría M1 o L)</label>
        {!privateTransport && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div><label className={label} htmlFor="guide-carrier-ruc">RUC del transportista</label>
            <div className="flex gap-1.5">
              <input id="guide-carrier-ruc" inputMode="numeric" maxLength={11} required={needsTransportData} value={form.carrierRuc} onChange={e => { const ruc = e.target.value.replace(/\D/g, ''); set({ carrierRuc: ruc }); setCarrierLookup({ loading: false }); if (ruc.length === 11) searchCarrier(ruc); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); searchCarrier(); } }} className={input} />
              <button type="button" onClick={() => searchCarrier()} disabled={carrierLookup.loading} title="Buscar en SUNAT" className="rounded-lg border border-gray-200 px-2.5 text-gray-600 hover:bg-gray-50 disabled:opacity-50">{carrierLookup.loading ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}</button>
            </div>
            {carrierLookup.error && <p className="mt-1 text-xs text-red-700">{carrierLookup.error}</p>}
            {carrierWarning && <p className="mt-1 text-xs text-amber-700">{carrierWarning}</p>}
          </div>
          <div><label className={label} htmlFor="guide-carrier-name">Razón social</label><input id="guide-carrier-name" required={needsTransportData || !!form.carrierRuc} maxLength={250} value={form.carrierName} onChange={e => set({ carrierName: e.target.value })} className={input} /></div>
          <div><label className={label} htmlFor="guide-carrier-mtc">Registro MTC (opcional)</label><input id="guide-carrier-mtc" maxLength={20} value={form.carrierMtc} onChange={e => set({ carrierMtc: upper(e.target.value) })} className={input} /></div>
        </div>}
        <>
          {!privateTransport && <p className="text-xs text-gray-500">Vehículo y conductor del transportista (opcional). Si los indicas, completa la placa y el conductor con su licencia.</p>}
          <div className="sm:w-48"><label className={label} htmlFor="guide-plate">Placa (sin guion)</label><input id="guide-plate" maxLength={8} required={vehicleRequired} placeholder="ABC123" value={form.vehiclePlate} onChange={e => set({ vehiclePlate: upper(e.target.value) })} className={input} /></div>
          {drivers.map((driver, index) => {
            const change = (value: Partial<typeof emptyDriver>) => setDrivers(drivers.map((current, position) => position === index ? { ...current, ...value } : current));
            return <div key={index} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-100 bg-gray-50 p-3 sm:grid-cols-[7rem_9rem_1fr_1fr_9rem_auto]">
              <div><label className={label}>Documento</label><SelectField aria-label={`Tipo de documento del conductor ${index + 1}`} value={driver.documentType} onChange={e => change({ documentType: e.target.value })} className={input}><option value="1">DNI</option><option value="4">Carné ext.</option><option value="7">Pasaporte</option></SelectField></div>
              <div><label className={label}>Número</label><input aria-label={`Documento del conductor ${index + 1}`} required={vehicleRequired} maxLength={15} value={driver.documentNumber} onChange={e => change({ documentNumber: upper(e.target.value) })} className={input} /></div>
              <div><label className={label}>Nombres</label><input aria-label={`Nombres del conductor ${index + 1}`} required={vehicleRequired || !!driver.documentNumber} maxLength={250} value={driver.firstName} onChange={e => change({ firstName: e.target.value.toUpperCase() })} className={input} /></div>
              <div><label className={label}>Apellidos</label><input aria-label={`Apellidos del conductor ${index + 1}`} required={vehicleRequired || !!driver.documentNumber} maxLength={250} value={driver.lastName} onChange={e => change({ lastName: e.target.value.toUpperCase() })} className={input} /></div>
              <div><label className={label}>Licencia</label><input aria-label={`Licencia del conductor ${index + 1}`} required={vehicleRequired || !!driver.documentNumber} maxLength={10} placeholder="Q12345678" value={driver.license} onChange={e => change({ license: upper(e.target.value) })} className={input} /></div>
              {drivers.length > 1 && <button type="button" title="Quitar conductor" onClick={() => setDrivers(drivers.filter((_, position) => position !== index))} className="self-end rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={15} /></button>}
            </div>;
          })}
          {drivers.length < 3 && <button type="button" onClick={() => setDrivers([...drivers, { ...emptyDriver }])} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline"><Plus size={14} /> Agregar conductor</button>}
        </>
      </section>

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-bold text-gray-800">Bienes a trasladar</h2>
        {items.map((item, index) => {
          const change = (value: Partial<DespatchItem>) => setItems(items.map((current, position) => position === index ? { ...current, ...value } : current));
          return <div key={index} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem_8rem_auto]">
            <div><label className={label}>Descripción</label><input aria-label={`Descripción del bien ${index + 1}`} required maxLength={500} value={item.description} onChange={e => change({ description: e.target.value })} className={input} /></div>
            <div><label className={label}>Unidad</label><input aria-label={`Unidad del bien ${index + 1}`} required maxLength={20} value={item.unit} onChange={e => change({ unit: e.target.value })} className={input} /></div>
            <div><label className={label}>Cantidad</label><input aria-label={`Cantidad del bien ${index + 1}`} type="number" min="0.0001" step="0.0001" required value={item.quantity || ''} onChange={e => change({ quantity: parseFloat(e.target.value) || 0 })} className={input} /></div>
            {items.length > 1 && <button type="button" title="Quitar bien" onClick={() => setItems(items.filter((_, position) => position !== index))} className="self-end rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={15} /></button>}
          </div>;
        })}
        <div><label className={label} htmlFor="guide-note">Observación (opcional)</label><input id="guide-note" maxLength={250} value={form.observation} onChange={e => set({ observation: e.target.value })} className={input} /></div>
      </section>

      <button type="submit" disabled={create.isPending || !status.ready} className="w-full rounded-xl bg-primary-600 py-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
        {create.isPending ? 'Enviando…' : !status.ready ? 'Emisión de guías no disponible' : status.simulation ? 'Generar guía de simulación' : 'Emitir guía de remisión'}
      </button>
    </form>
  );
}

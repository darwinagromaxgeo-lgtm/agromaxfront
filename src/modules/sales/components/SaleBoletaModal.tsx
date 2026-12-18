import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../../shared/components/Modal';
import type { Sale } from '../../../shared/types';
import { BillingRecipientForm } from '../../billing/components/BillingRecipientForm';
import { billingService } from '../../billing/services/billingService';
import type { BillingDocument, BillingDraftInput, BillingParty } from '../../billing/types';
import { recipientFormError, recipientFormFromParty, recipientParty, type RecipientFormState } from '../../billing/utils/recipientForm';
import { SaleBillingDocuments } from './SaleBillingDocuments';

const primaryButton = 'rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50';
const secondaryButton = 'rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const amount = (value: number) => `S/ ${value.toFixed(2)}`;

function errorMessage(error: unknown) {
  const message = (error as { response?: { data?: { message?: unknown } } } | undefined)?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : error instanceof Error ? error.message : 'Revisa el estado de la boleta y vuelve a intentar.';
}

function sameRecipient(left: BillingParty, right: BillingParty) {
  return (['name', 'documentType', 'documentNumber', 'address', 'email'] as const).every(key => (left[key] || '') === (right[key] || ''));
}

function sameBoleta(reviewed: BillingDocument, current: BillingDocument) {
  return current.documentType === 'BOLETA' && current.saleId === reviewed.saleId && current.branchId === reviewed.branchId
    && reviewed.companyId === current.companyId && reviewed.issuer.documentNumber === current.issuer.documentNumber
    && reviewed.taxType === current.taxType && reviewed.total === current.total
    && reviewed.items.length === current.items.length
    && reviewed.items.every((item, index) => {
      const saved = current.items[index];
      return item.productId === saved.productId && item.description === saved.description && item.unit === saved.unit
        && item.quantity === saved.quantity && item.unitPrice === saved.unitPrice && item.taxRate === saved.taxRate
        && item.taxAmount === saved.taxAmount && item.total === saved.total;
    });
}

export function SaleBoletaModal({ sale, branchId, onClose, onPreview }: {
  sale: Sale;
  branchId: string;
  onClose: () => void;
  onPreview: (document: BillingDocument) => void;
}) {
  const queryClient = useQueryClient();
  const [recipientOverride, setRecipientOverride] = useState<RecipientFormState | null>(null);
  const [legacyConfirmed, setLegacyConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const connection = useQuery({ queryKey: ['billing-connection', branchId], queryFn: billingService.status, staleTime: 30_000, retry: false });
  const groups = useQuery({ queryKey: ['billing-groups', branchId, sale.id], queryFn: () => billingService.groups(sale.id), retry: false });
  const documents = useQuery({ queryKey: ['sale-boleta', branchId, sale.id], queryFn: () => billingService.forSales([sale.id]), retry: false });
  const currentDocuments = documents.data?.filter(document => document.status !== 'DISCARDED') ?? [];
  const existing = currentDocuments[0];
  const group = groups.data?.length === 1 ? groups.data[0] : undefined;
  const eligibleGroup = group && group.billingEnabled !== false && Math.round(group.total * 100) === Math.round(sale.total * 100);
  const finished = existing?.status !== 'DRAFT' ? existing : undefined;
  const receiver = useQuery({
    queryKey: ['billing-sale-receiver', branchId, sale.id],
    queryFn: () => billingService.saleReceiver(sale.id),
    enabled: !!eligibleGroup && documents.isSuccess && !existing,
    retry: false,
  });
  const recipient = recipientOverride ?? recipientFormFromParty(existing?.receiver ?? receiver.data);
  const recipientError = recipientFormError(recipient, sale.total);
  const canPrepare = !!eligibleGroup && !sale.isCredit
    && documents.isSuccess && !documents.isFetching && currentDocuments.length <= 1
    && (!existing || (existing.documentType === 'BOLETA' && existing.status === 'DRAFT'
      && existing.companyId === group.companyId && existing.taxType === group.taxType && existing.total === group.total));
  const input: BillingDraftInput | null = canPrepare && !recipientError
    && (existing || (receiver.isSuccess && !receiver.isFetching))
    ? { saleId: sale.id, companyId: group.companyId, taxType: group.taxType, documentType: 'BOLETA', receiver: recipientParty(recipient) } : null;
  const preview = useQuery({
    queryKey: ['billing-preview', branchId, input],
    queryFn: () => billingService.preview(input!),
    enabled: !!input && !existing,
    retry: false,
  });
  const reviewed = existing ?? preview.data;
  const configured = connection.data?.ready && !!connection.data.series?.BOLETA && !!connection.data.environment && connection.data.environment !== 'simulation'
    && connection.data.supportedDocumentTypes.includes('BOLETA');
  const ready = !!(reviewed && configured && connection.data?.issuerRuc === reviewed.issuer.documentNumber)
    && !connection.isFetching && !preview.isFetching && !preview.error;
  const canIssue = !!input && !!reviewed && reviewed.paymentCondition === 'CONTADO'
    && ready && (!reviewed.legacyTaxData || !!existing || legacyConfirmed);

  const refresh = (result?: BillingDocument) => {
    if (result) {
      queryClient.setQueryData<BillingDocument[]>(['sale-boleta', branchId, sale.id], previous => [
        ...(previous ?? []).filter(document => document.id !== result.id), result,
      ]);
      queryClient.setQueryData(['billing-detail', branchId, result.id], result);
    }
    void queryClient.invalidateQueries({ queryKey: ['sales-billing'] });
    void queryClient.invalidateQueries({ queryKey: ['billing'] });
    void queryClient.invalidateQueries({ queryKey: ['sales'] });
  };

  const run = async (operation: () => Promise<BillingDocument | undefined>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      refresh(await operation());
    } catch (cause) {
      if (mounted.current) {
        setError(errorMessage(cause));
        await documents.refetch();
      }
      refresh();
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const confirm = () => {
    if (!canIssue || !input || !reviewed || !input.receiver) return;
    const confirmedReceiver = input.receiver;
    void run(async () => {
      let draft = existing ?? await billingService.create({ ...input, legacyTaxConfirmed: legacyConfirmed });
      if (!mounted.current) return draft;
      if (!sameBoleta(reviewed, draft)) {
        refresh(draft);
        throw new Error('Los datos de la boleta cambiaron. Revisa el borrador actualizado antes de emitir.');
      }
      if (!sameRecipient(draft.receiver, confirmedReceiver)) {
        draft = await billingService.updateReceiver({ id: draft.id, receiver: confirmedReceiver, expectedRevision: draft.receiverRevision ?? 0 });
      }
      if (!mounted.current) return draft;
      return billingService.issue({ id: draft.id, receiverRevision: draft.receiverRevision ?? 0 });
    });
  };

  const loadError = groups.error || documents.error || receiver.error;
  const loading = groups.isFetching || documents.isFetching || receiver.isFetching;
  const noteNumber = sale.noteSeries && sale.noteNumber ? `${sale.noteSeries}-${String(sale.noteNumber).padStart(8, '0')}` : sale.id.slice(-8).toUpperCase();
  const billingLink = existing ? `/billing?documentId=${existing.id}` : `/billing?saleId=${sale.id}`;

  return <Modal isOpen onClose={onClose} closeDisabled={busy} title="Emitir boleta desde Ventas" size="lg"
    description={<p className="mt-1 text-sm text-gray-600">Venta {noteNumber} · {amount(sale.total)}</p>}>
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {finished ? <>
        <SaleBillingDocuments documents={currentDocuments} onPreview={onPreview} />
        {finished.status === 'PENDING' && <button type="button" className={secondaryButton} disabled={busy} onClick={() => void run(() => billingService.checkStatus(finished.id))}>{busy ? 'Consultando…' : 'Consultar estado SUNAT'}</button>}
        <button type="button" disabled={busy} className={secondaryButton} onClick={onClose}>Cerrar</button>
      </> : loading ? <p role="status" className="text-sm text-gray-600">Cargando los datos de la venta…</p>
        : loadError ? <p role="alert" className="text-sm text-red-700">{errorMessage(loadError)}</p>
        : !canPrepare ? <div className="space-y-3">
          <p className="text-sm text-gray-700">{group?.billingEnabled === false
            ? `Hay productos habilitados solo para nota de venta${group.blockedProducts?.length ? ` · ${group.blockedProducts.join(', ')}` : ''}.`
            : 'La venta necesita revisar sus grupos de facturación o su comprobante previo.'}</p>
          <Link to={billingLink} className="inline-block text-sm font-semibold text-primary-700 underline">Revisar en Facturación</Link>
        </div> : <>
          {group && <dl className="grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 text-sm">
            <div><dt className="text-gray-600">Emisor</dt><dd className="font-semibold text-gray-900">{group.companyName}</dd></div>
            <div><dt className="text-gray-600">Total de la boleta</dt><dd className="font-semibold text-gray-900">{amount(group.total)}</dd></div>
          </dl>}
          <BillingRecipientForm value={recipient} onChange={value => { setRecipientOverride(value); setLegacyConfirmed(false); }}
            total={sale.total} documentType="BOLETA" disabled={busy} heading="Receptor de la boleta" />
          {preview.isFetching && <p role="status" className="text-sm text-gray-600">Verificando los datos de la boleta…</p>}
          {preview.error && <p role="alert" className="text-sm text-red-700">{errorMessage(preview.error)}</p>}
          {reviewed?.legacyTaxData && !existing && <label className="block rounded-lg border border-amber-200 p-3 text-sm text-gray-800">
            <input type="checkbox" checked={legacyConfirmed} onChange={event => setLegacyConfirmed(event.target.checked)} disabled={busy} className="mr-2" />
            Revisé los datos tributarios y los importes de esta venta anterior.
          </label>}
          {reviewed && <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
            <span>{reviewed.taxType} · {reviewed.items.length} producto(s)</span>
            <button type="button" onClick={() => onPreview({ ...reviewed, receiver: input?.receiver ?? reviewed.receiver })} className="font-semibold text-primary-700 underline">Ver vista previa</button>
          </div>}
          {!connection.isFetching && (!configured || (!!reviewed && connection.data?.issuerRuc !== reviewed.issuer.documentNumber)) &&
            <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {configured ? 'El facturador está configurado para otro emisor.' : connection.data?.message || 'La conexión con el facturador no está disponible.'}
              <button type="button" className="ml-2 font-semibold underline" onClick={() => void connection.refetch()}>Volver a comprobar</button>
            </div>}
          {ready && <p className="text-sm text-gray-600">{connection.data?.environment === 'production' ? 'Al confirmar, la boleta se envía a SUNAT.' : 'Emisión en ambiente de pruebas.'}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={secondaryButton} disabled={busy} onClick={onClose}>Cerrar</button>
            <button type="button" className={primaryButton} disabled={busy || !canIssue} onClick={confirm}>{busy ? 'Procesando…' : 'Confirmar y emitir boleta'}</button>
          </div>
        </>}
    </div>
  </Modal>;
}

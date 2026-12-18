import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../../shared/components/Modal';
import { billingService } from '../../billing/services/billingService';
import { creditNoteService } from '../../billing/services/creditNoteService';
import type { BillingCreditNote, BillingDocument, BillingStatus, CreditNoteInput } from '../../billing/types';
import { billingReference } from '../utils/saleBilling';

const button = 'rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const confirmButton = 'rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50';
const statusLabels: Record<BillingStatus, string> = {
  DRAFT: 'Borrador', SENDING: 'Enviando', PENDING: 'Pendiente de SUNAT', UNKNOWN: 'Requiere revisión',
  ACCEPTED: 'Aceptada por SUNAT', REJECTED: 'Rechazada por SUNAT', DISCARDED: 'Descartada',
};
const unresolvedStatuses = ['SENDING', 'PENDING', 'UNKNOWN'];

function creditError(error: unknown) {
  const message = (error as { response?: { data?: { message?: unknown } } } | undefined)?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : error instanceof Error ? error.message : 'No se pudo completar la operación.';
}

export function SaleCreditNoteModal({ original, onClose, onPreview }: {
  original: BillingDocument;
  onClose: () => void;
  onPreview: (note: BillingCreditNote) => void;
}) {
  const client = useQueryClient();
  const branchId = original.branchId;
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  const request = useRef<{ reason: string; id: string } | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const queryKey = ['credit-note-availability', branchId, original.id];
  const availability = useQuery({ queryKey, queryFn: () => creditNoteService.availability(original.id), retry: false });
  const connection = useQuery({ queryKey: ['billing-connection', branchId], queryFn: billingService.status, staleTime: 30_000, retry: false });
  const source = availability.data?.original ?? original;
  const registered = availability.data?.notes.filter(note => note.status !== 'DISCARDED').slice(-1)[0];
  const active = availability.data?.notes.find(note => note.status === 'DRAFT' || unresolvedStatuses.includes(note.status))
    ?? availability.data?.notes.filter(note => note.status === 'ACCEPTED').slice(-1)[0];
  const draft = active?.status === 'DRAFT' ? active : undefined;
  const previousCredit = availability.data?.items.some(item => item.creditedQuantity > 0);
  const fiscalOnlyDraft = draft?.reasonCode === '01' && draft.cancelSaleOnAcceptance === false;
  const canPrepare = availability.isSuccess && !availability.isFetching && source.status === 'ACCEPTED'
    && !source.cancelledByCreditNoteId && (fiscalOnlyDraft || (!active && !previousCredit));
  const configured = connection.data?.ready && connection.data.creditNotes?.ready && connection.data.creditNotes.cancellationReady
    && !!connection.data.creditNotes.series[source.documentType] && connection.data.environment === source.environment
    && connection.data.issuerRuc === source.issuer.documentNumber;
  const noteResult = active?.status === 'DRAFT' ? undefined : active ?? registered;
  const resultForDisplay = noteResult?.status === 'REJECTED' && reason.trim() ? undefined : noteResult;
  const fullCancellationLink = `/billing?documentId=${source.id}&cancelSale=1`;
  const originalLink = `/billing?documentId=${source.id}`;

  const refresh = (result?: BillingCreditNote) => {
    if (result) {
      client.setQueryData(['credit-note-detail', branchId, result.id], result);
      client.setQueryData<typeof availability.data>(queryKey, previous => previous && ({
        ...previous,
        notes: [...previous.notes.filter(note => note.id !== result.id), result],
      }));
    }
    for (const key of ['billing-credit-notes', 'sales-billing', 'billing', 'billing-detail', 'sales']) {
      void client.invalidateQueries({ queryKey: [key] });
    }
  };

  const run = async (action: () => Promise<BillingCreditNote>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await action();
      refresh(result);
      if (mounted.current && result.status !== 'DRAFT') setReason('');
    } catch (cause) {
      if (mounted.current) {
        setError(creditError(cause));
        await availability.refetch();
      }
      refresh();
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const canIssue = canPrepare && configured && !connection.isFetching && (fiscalOnlyDraft || !!reason.trim());
  const confirm = () => {
    if (!canIssue) return;
    void run(async () => {
      let note = draft;
      if (!note) {
        const description = reason.trim();
        if (request.current?.reason !== description) request.current = { reason: description, id: crypto.randomUUID() };
        const data: CreditNoteInput = {
          originalDocumentId: source.id, returnType: 'CANCEL', cancelSaleOnAcceptance: false, reason: description,
        };
        note = await creditNoteService.create({ ...data, requestId: request.current.id });
      }
      if (note.originalDocumentId !== source.id || note.branchId !== branchId || note.reasonCode !== '01'
        || note.cancelSaleOnAcceptance !== false || note.total !== source.total) {
        throw new Error('La nota guardada requiere revisión en Facturación antes de emitir.');
      }
      if (!mounted.current || note.status !== 'DRAFT') return note;
      return creditNoteService.issue(note.id);
    });
  };

  return <Modal isOpen onClose={onClose} closeDisabled={busy} title="Anular comprobante con nota de crédito" size="lg"
    description={<p className="mt-1 text-sm text-gray-600">{source.documentType === 'BOLETA' ? 'Boleta' : 'Factura'} {billingReference(source)}</p>}>
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 text-sm">
        <div><dt className="text-gray-600">Cliente</dt><dd className="font-semibold text-gray-900">{source.receiver.name}</dd></div>
        <div><dt className="text-gray-600">Importe a acreditar</dt><dd className="font-semibold text-gray-900">S/ {source.total.toFixed(2)}</dd></div>
      </dl>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {resultForDisplay && <div className="rounded-lg border border-gray-200 p-3 text-sm">
        <p className="font-semibold">{statusLabels[resultForDisplay.status]} {resultForDisplay.series && `· ${billingReference(resultForDisplay)}`}</p>
        {resultForDisplay.sunatDescription && <p className="mt-1 text-gray-700">{resultForDisplay.sunatDescription}</p>}
        {resultForDisplay.status === 'ACCEPTED' && resultForDisplay.cancelSaleOnAcceptance === false &&
          <p className="mt-1 text-gray-700">El comprobante quedó anulado. La venta está disponible para volver a emitir.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => onPreview(resultForDisplay)}>Ver nota de crédito</button>
          {unresolvedStatuses.includes(resultForDisplay.status) && resultForDisplay.cancelSaleOnAcceptance === false && <button
            type="button" className={button} disabled={busy} onClick={() => void run(() => creditNoteService.check(resultForDisplay.id))}>
            {busy ? 'Consultando…' : 'Consultar estado'}
          </button>}
          <Link className={button} to={resultForDisplay.cancelSaleOnAcceptance === false ? originalLink : fullCancellationLink}>Abrir en Facturación</Link>
        </div>
      </div>}
      {availability.isFetching && !availability.data && <p role="status" className="text-sm text-gray-600">Consultando el comprobante…</p>}
      {availability.error && <p role="alert" className="text-sm text-red-700">{creditError(availability.error)}</p>}
      {canPrepare ? <>
        <p className="rounded-lg bg-primary-50 p-3 text-sm text-primary-900">Se anula el comprobante. La venta, el stock y los cobros se conservan.</p>
        {fiscalOnlyDraft && draft ? <p className="text-sm text-gray-700">Motivo registrado · {draft.reasonDescription}</p>
          : <label className="block text-sm font-semibold text-gray-800">
            Motivo de anulación
            <textarea rows={2} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} disabled={busy}
              placeholder="Ej. El cliente solicitó corregir el comprobante" className="mt-1 block w-full rounded-lg border border-gray-200 p-2.5 text-sm font-normal" />
          </label>}
        {!connection.isFetching && !configured && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {connection.data?.creditNotes?.message || 'Revisa la conexión de notas de crédito para este emisor y ambiente.'}
        </p>}
        {configured && <p className="text-sm text-gray-600">{connection.data?.environment === 'production' ? 'Al confirmar, la nota de crédito se envía a SUNAT.' : 'Emisión en ambiente de pruebas.'}</p>}
      </> : availability.data && !resultForDisplay && <p className="text-sm text-gray-700">
        Este comprobante requiere revisar su historial de notas.
        <Link className="ml-2 font-semibold text-primary-700 underline" to={originalLink}>Revisar en Facturación</Link>
      </p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={button} disabled={busy} onClick={onClose}>Cerrar</button>
        {canPrepare && <button type="button" className={confirmButton} disabled={busy || !canIssue} onClick={confirm}>
          {busy ? 'Procesando…' : 'Confirmar y emitir nota de crédito'}
        </button>}
      </div>
    </div>
  </Modal>;
}

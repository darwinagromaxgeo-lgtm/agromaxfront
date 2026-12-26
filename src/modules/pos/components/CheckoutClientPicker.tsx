import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, UserPlus, X } from 'lucide-react';
import { clientService } from '../../clients/services/clientService';
import { useCreateClient } from '../../clients/hooks/useClients';
import { lookupService, type RucResult } from '../../../shared/services/lookupService';
import type { Client } from '../../../shared/types';

const digits = (value: string) => /^\d+$/.test(value);
const docKind = (value?: string) => value?.length === 11 ? 'RUC' : value?.length === 8 ? 'DNI' : '';
const listOf = (result: any): Client[] => Array.isArray(result) ? result : result?.data || [];

/** SUNAT status of a RUC; cached so a client is not looked up again in every sale. */
export function useRucStatus(ruc?: string, enabled = true) {
  return useQuery<RucResult>({
    queryKey: ['ruc-status', ruc], queryFn: () => lookupService.searchByRuc(ruc!),
    enabled: enabled && !!ruc && /^(10|20)\d{9}$/.test(ruc), staleTime: 6 * 60 * 60_000, retry: false,
  });
}

export function RucStatusChips({ status }: { status?: RucResult }) {
  if (!status?.estado) return null;
  const active = /^ACTIVO$/i.test(status.estado.trim());
  const found = !status.condicion || /^HABIDO$/i.test(status.condicion.trim());
  const chip = (ok: boolean, text: string) => <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${ok ? 'bg-primary-50 text-primary-700' : 'bg-red-50 text-red-700'}`}>{text}</span>;
  return <span className="inline-flex flex-wrap items-center gap-1">SUNAT: {chip(active, status.estado.toUpperCase())}{status.condicion && chip(found, status.condicion.toUpperCase())}</span>;
}

/**
 * One field for the whole client step: type a name, DNI or RUC. Registered clients appear
 * as you type; an unregistered DNI/RUC is looked up (RENIEC/SUNAT) and registered with one click.
 */
export function CheckoutClientPicker({ selected, onSelect, onManual, debt, requirement, requireRuc, disabled = false }: {
  selected?: Client; onSelect: (client: Client | undefined) => void; onManual: () => void;
  debt?: { pending: number; accounts: number }; requirement: string; requireRuc: boolean; disabled?: boolean;
}) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const createClient = useCreateClient();
  useEffect(() => { const timer = setTimeout(() => setQuery(text.trim()), 250); return () => clearTimeout(timer); }, [text]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const searching = query.length >= 2 && !selected;
  const expanded = open && searching;
  const matches = useQuery({ queryKey: ['clients', 'checkout-search', query], queryFn: () => clientService.getAll({ search: query, limit: 8 }).then(listOf), enabled: searching, staleTime: 30_000 });
  const found = (matches.data || []).filter(client => client.isActive);
  const fullDocument = digits(query) && (query.length === 8 || query.length === 11);
  const exact = found.find(client => client.documentNumber === query);
  const lookup = useQuery({
    queryKey: ['checkout-lookup', query],
    queryFn: async () => query.length === 8
      ? { kind: 'DNI' as const, name: (await lookupService.searchByDni(query)).nombreCompleto }
      : { kind: 'RUC' as const, ...(await lookupService.searchByRuc(query)), name: '' },
    enabled: searching && fullDocument && matches.isSuccess && !exact, staleTime: 60 * 60_000, retry: false,
  });
  const lookedUpName = lookup.data ? (lookup.data.kind === 'DNI' ? lookup.data.name : (lookup.data as RucResult).razonSocial) : '';
  const selectedRuc = selected?.documentNumber?.length === 11 ? selected.documentNumber : undefined;
  const rucStatus = useRucStatus(selectedRuc, requireRuc);

  const choose = (client: Client) => { onSelect(client); setText(''); setQuery(''); setOpen(false); };
  const register = async () => {
    if (!lookup.data || createClient.isPending) return;
    try {
      const client: Client = await createClient.mutateAsync({ name: lookedUpName, documentNumber: query, ...(lookup.data.kind === 'RUC' && (lookup.data as RucResult).direccion ? { address: (lookup.data as RucResult).direccion } : {}) });
      choose(client);
    } catch { /* the hook shows the error */ }
  };
  const options = found.length;
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setHighlight(current => Math.min(current + 1, Math.max(options - 1, 0))); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight(current => Math.max(current - 1, 0)); }
    else if (event.key === 'Enter' && open && (options || lookup.data)) {
      event.preventDefault();
      if (exact) choose(exact); else if (found[highlight]) choose(found[highlight]); else void register();
    } else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
  };

  const required = requirement !== 'Opcional';
  return <div ref={box} className="relative" data-no-enter-submit>
    <div className="mb-2 flex items-center justify-between">
      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Cliente</span>
      <span className={`text-xs font-semibold ${required ? 'text-amber-700' : 'text-gray-400'}`}>{requirement}</span>
    </div>
    {selected ? <div className={`rounded-xl border bg-white p-3 ${requireRuc && selected.documentNumber?.length !== 11 ? 'border-amber-300' : 'border-primary-200'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-gray-900">{selected.name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
            {selected.documentNumber ? <span>{docKind(selected.documentNumber) || 'Doc.'} {selected.documentNumber}</span> : <span>Sin documento</span>}
            {debt && debt.accounts > 0 ? <span className="rounded bg-orange-50 px-1.5 py-0.5 font-bold text-orange-700">Debe S/ {debt.pending.toFixed(2)} · {debt.accounts} {debt.accounts === 1 ? 'cuenta' : 'cuentas'}</span>
              : debt ? <span className="rounded bg-primary-50 px-1.5 py-0.5 font-bold text-primary-700">Sin deuda</span> : null}
            {requireRuc && selectedRuc && (rucStatus.isFetching ? <span className="text-gray-400">Consultando SUNAT…</span> : <RucStatusChips status={rucStatus.data} />)}
          </p>
          {requireRuc && selected.documentNumber?.length !== 11 && <p className="mt-1 text-xs font-semibold text-amber-800">La factura necesita un cliente con RUC.</p>}
        </div>
        <button type="button" disabled={disabled} onClick={() => onSelect(undefined)} aria-label="Quitar cliente" title="Quitar cliente" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><X size={16} /></button>
      </div>
    </div> : <>
      <label className="dropdown-trigger flex focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/25">
        <Search size={16} className="shrink-0 text-gray-400" aria-hidden="true" />
        <input value={text} disabled={disabled} onChange={event => { setText(event.target.value); setOpen(true); setHighlight(0); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
          role="combobox" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && found[highlight] ? `${listId}-${highlight}` : undefined}
          aria-label="Buscar cliente por DNI, RUC o nombre" placeholder={requireRuc ? 'RUC o razón social' : 'DNI, RUC o nombre'} autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
        {digits(text) && docKind(text) && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-bold text-gray-600">{docKind(text)}</span>}
      </label>
      {expanded && <div id={listId} role="listbox" aria-label="Clientes encontrados" className="dropdown-panel absolute inset-x-0 z-20 mt-1 max-h-72">
        {matches.isFetching && !found.length && <p className="flex items-center gap-2 px-3 py-2 text-sm text-gray-500"><Loader2 size={14} className="animate-spin" /> Buscando…</p>}
        {found.map((client, index) => <button key={client.id} id={`${listId}-${index}`} type="button" role="option" tabIndex={-1} aria-selected={index === highlight} onMouseEnter={() => setHighlight(index)}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(client)} className="dropdown-option">
          <span className="min-w-0 truncate font-semibold text-gray-800">{client.name}</span>
          <span className="shrink-0 font-mono text-xs text-gray-500">{client.documentNumber || 'Sin doc.'}</span>
        </button>)}
        {fullDocument && !exact && <div className="border-t border-gray-100 px-3 py-2 text-sm">
          {lookup.isFetching ? <p className="flex items-center gap-2 text-gray-500"><Loader2 size={14} className="animate-spin" /> Consultando {query.length === 8 ? 'RENIEC' : 'SUNAT'}…</p>
            : lookup.data ? <div className="flex items-center justify-between gap-2">
              <div className="min-w-0"><p className="truncate font-semibold text-gray-800">{lookedUpName}</p><p className="text-xs text-gray-500">No registrado · {lookup.data.kind === 'RUC' ? <RucStatusChips status={lookup.data as RucResult} /> : `DNI ${query}`}</p></div>
              <button type="button" onClick={() => void register()} disabled={createClient.isPending} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{createClient.isPending ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Registrar y usar</button>
            </div>
            : lookup.isError ? <p className="text-amber-800">No se encontró el {query.length === 8 ? 'DNI' : 'RUC'}. <button type="button" className="font-bold underline" onClick={onManual}>Registrar a mano</button></p> : null}
        </div>}
        {!matches.isFetching && !found.length && !fullDocument && <p className="px-3 py-2 text-sm text-gray-500">Sin coincidencias. Escribe el DNI (8) o RUC (11) completo para consultarlo.</p>}
      </div>}
      <button type="button" disabled={disabled} onClick={onManual} className="mt-1.5 text-xs font-semibold text-primary-700 hover:underline">+ Registrar cliente a mano</button>
    </>}
  </div>;
}


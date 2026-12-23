import { ArrowRight } from 'lucide-react';
import { formatStockQuantity } from '../../stock/utils/stockAdjustment';
import type { BranchTransfer } from '../services/branchTransferService';

const dateInLima = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/Lima',
});

function StockAtTransfer({ branch, direction, before, after }: {
  branch: string; direction: 'Salida de' | 'Ingreso a'; before: number; after: number;
}) {
  return (
    <div role="group" aria-label={`${direction} ${branch}`} className="min-w-0 rounded-lg border border-gray-200 bg-white p-3">
      <p className="text-xs font-medium text-gray-500">{direction}</p>
      <p className="break-words text-sm font-semibold text-gray-900">{branch}</p>
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <div>
          <dt className="text-gray-500">Antes</dt>
          <dd className="font-medium tabular-nums text-gray-700">{before == null ? 'Sin dato' : formatStockQuantity(before)}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Después</dt>
          <dd className="font-bold tabular-nums text-gray-900">{after == null ? 'Sin dato' : formatStockQuantity(after)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function BranchTransferHistoryEntry({ transfer }: { transfer: BranchTransfer }) {
  const { fromBranchName, toBranchName, items, reference, transferredByName, companyName, createdAt, notes } = transfer;

  return (
    <article className="p-4">
      <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-gray-900">
            <span>{fromBranchName}</span>
            <ArrowRight size={15} aria-hidden="true" className="text-gray-400" />
            <span className="sr-only">a</span>
            <span>{toBranchName}</span>
          </h3>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
            <time dateTime={createdAt}>{dateInLima.format(new Date(createdAt))}</time>
            {transferredByName && <span>Registró {transferredByName}</span>}
            {companyName && <span>{companyName}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary-50 px-2.5 py-1 font-semibold text-primary-800">Completada</span>
          <span className="font-mono font-semibold text-gray-700">{reference}</span>
        </div>
      </header>

      <ul className="mt-4 space-y-2">
        {items.map(item => {
          const unit = /^(und\.?|unidad(?:es)?)$/i.test(item.unit?.trim())
            ? (item.quantity === 1 ? 'unidad' : 'unidades')
            : item.unit;
          return (
            <li key={item.productId} className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,0.75fr)_repeat(2,minmax(0,1fr))]">
              <div className="col-span-2 min-w-0 lg:col-span-1 lg:pr-2">
                <h4 className="break-words text-sm font-semibold leading-snug text-gray-900">{item.productName}</h4>
                {!!item.lots?.length && <p className="mt-1 break-words text-xs text-gray-600">Lotes: {item.lots.map(lot => `${lot.lotNumber} (${formatStockQuantity(lot.quantity)})`).join(', ')}</p>}
              </div>
              <dl className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-primary-50 p-3 lg:col-span-1 lg:block">
                <dt className="text-xs font-semibold text-primary-800">Cantidad enviada</dt>
                <dd className="text-lg font-bold tabular-nums text-primary-900">
                  {formatStockQuantity(item.quantity)}{unit && <span className="text-xs font-medium"> {unit}</span>}
                </dd>
              </dl>
              <StockAtTransfer branch={fromBranchName} direction="Salida de" before={item.sourcePrevious} after={item.sourceCurrent} />
              <StockAtTransfer branch={toBranchName} direction="Ingreso a" before={item.destinationPrevious} after={item.destinationCurrent} />
            </li>
          );
        })}
      </ul>
      {notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-600"><strong>Observación</strong> {notes}</p>}
    </article>
  );
}

import type { ElementType, MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Ban, CheckCircle2, Download, Eye, Loader2, Pencil, ShoppingCart, ArrowRightLeft } from 'lucide-react';
import type { PurchaseOrder } from '../../../shared/types';
import { WriteAccess } from '../../../shared/components/WriteAccess';
import { canEditOrder } from '../utils/purchaseOrderLabels';

export interface PurchaseOrderActionHandlers {
  onView?: (order: PurchaseOrder) => void;
  onPdf: (order: PurchaseOrder) => void;
  onApprove: (order: PurchaseOrder) => void;
  onCancel: (order: PurchaseOrder) => void;
  /** Id of the order whose PDF is being generated. */
  pdfBusyId?: string | null;
  /** Called before following a link (e.g. to close the detail modal). */
  onNavigate?: () => void;
}

type Tone = 'neutral' | 'primary' | 'danger' | 'info';
const ICON_TONE: Record<Tone, string> = {
  neutral: 'text-gray-500 hover:text-primary-700 hover:bg-gray-100',
  primary: 'text-primary-700 hover:bg-primary-50',
  danger: 'text-red-600 hover:bg-red-50',
  info: 'text-blue-600 hover:bg-blue-50',
};
const BUTTON_TONE: Record<Tone, string> = {
  neutral: 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
  primary: 'bg-primary-600 text-white hover:bg-primary-700',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
  info: 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100',
};

interface ActionProps { label: string; ariaLabel: string; icon: ElementType; tone: Tone; layout: 'icons' | 'buttons'; to?: string; onClick?: () => void; busy?: boolean; onNavigate?: () => void }

function Action({ label, ariaLabel, icon: Icon, tone, layout, to, onClick, busy, onNavigate }: ActionProps) {
  const className = layout === 'icons'
    ? `inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50 ${ICON_TONE[tone]}`
    : `inline-flex min-h-10 flex-1 basis-[calc(50%-0.25rem)] sm:basis-auto sm:flex-none items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50 ${BUTTON_TONE[tone]}`;
  const content: ReactNode = <>{busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Icon size={15} aria-hidden="true" />}{layout === 'buttons' && label}</>;
  const stop = (event: MouseEvent) => event.stopPropagation();
  if (to) {
    return <Link to={to} className={className} title={ariaLabel} aria-label={layout === 'icons' ? ariaLabel : undefined} onClick={(event) => { stop(event); onNavigate?.(); }}>{content}</Link>;
  }
  return (
    <button type="button" className={className} title={ariaLabel} aria-label={layout === 'icons' ? ariaLabel : undefined} disabled={busy}
      onClick={(event) => { stop(event); onClick?.(); }}>
      {content}
    </button>
  );
}

/** Row, card and detail actions of a purchase order, according to its status. Write actions are hidden for read-only profiles. */
export function PurchaseOrderActions({ order, layout, handlers }: { order: PurchaseOrder; layout: 'icons' | 'buttons'; handlers: PurchaseOrderActionHandlers }) {
  const common = { layout, onNavigate: handlers.onNavigate };
  const number = order.orderNumber;
  return (
    <div className={layout === 'icons' ? 'flex items-center gap-0.5' : 'flex flex-wrap gap-2'}>
      {handlers.onView && <Action {...common} label="Ver" ariaLabel={`Ver ${number}`} icon={Eye} tone="neutral" onClick={() => handlers.onView!(order)} />}
      <Action {...common} label="PDF" ariaLabel={`Descargar PDF de ${number}`} icon={Download} tone="neutral" busy={handlers.pdfBusyId === order.id} onClick={() => handlers.onPdf(order)} />
      {order.status === 'CONVERTED' && order.convertedPurchaseId && (
        <Action {...common} label="Ver compra" ariaLabel={`Ver la compra de ${number}`} icon={ShoppingCart} tone="primary" to={`/purchases/${order.convertedPurchaseId}`} />
      )}
      <WriteAccess>
        {canEditOrder(order) && <Action {...common} label="Editar" ariaLabel={`Editar ${number}`} icon={Pencil} tone="neutral" to={`/purchase-orders/${order.id}/edit`} />}
        {order.status === 'PENDING' && <Action {...common} label="Aprobar" ariaLabel={`Aprobar ${number}`} icon={CheckCircle2} tone="info" onClick={() => handlers.onApprove(order)} />}
        {order.status === 'APPROVED' && <Action {...common} label="Convertir en compra" ariaLabel={`Convertir ${number} en compra`} icon={ArrowRightLeft} tone="primary" to={`/purchases/new?fromOrder=${order.id}`} />}
        {canEditOrder(order) && <Action {...common} label="Anular" ariaLabel={`Anular ${number}`} icon={Ban} tone="danger" onClick={() => handlers.onCancel(order)} />}
      </WriteAccess>
    </div>
  );
}

import type { ElementType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CalendarDays, CreditCard, History, MapPin, Package, UserRound } from 'lucide-react';
import type { Company, PurchaseOrder } from '../../../shared/types';
import { Modal } from '../../../shared/components/Modal';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { numberToWords } from '../../quotes/utils/numberToWords';
import { usePurchaseOrder } from '../hooks/usePurchaseOrders';
import {
  PURCHASE_ORDER_CONDITIONS, TAX_TYPE_LABEL, addDaysToDate, formatMoney, formatOrderDate, formatOrderMoment, paymentTermsLabel, toDateInput,
} from '../utils/purchaseOrderLabels';
import { PurchaseOrderActions, type PurchaseOrderActionHandlers } from './PurchaseOrderActions';
import { PurchaseOrderStatusBadge } from './PurchaseOrderStatusBadge';

function Section({ title, icon: Icon, children }: { title: string; icon: ElementType; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <h3 className="flex items-center gap-2 border-b border-gray-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-gray-600">
        <Icon size={15} className="text-primary-600" aria-hidden="true" /> {title}
      </h3>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Item({ label, children, wide = false }: { label: string; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-gray-800">{children || <span className="text-gray-400">—</span>}</dd>
    </div>
  );
}

function HistoryEntry({ title, detail, tone = 'gray' }: { title: string; detail: ReactNode; tone?: 'gray' | 'blue' | 'red' | 'primary' }) {
  const dot = { gray: 'bg-gray-400', blue: 'bg-blue-500', red: 'bg-red-500', primary: 'bg-primary-600' }[tone];
  return (
    <li className="relative pl-5">
      <span aria-hidden="true" className={`absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full ${dot}`} />
      <p className="text-sm font-semibold text-gray-800">{title}</p>
      <div className="text-xs text-gray-500">{detail}</div>
    </li>
  );
}

export function PurchaseOrderDetailModal({ orderId, onClose, handlers }: { orderId: string | null; onClose: () => void; handlers: PurchaseOrderActionHandlers }) {
  const { data: order, isLoading, isError } = usePurchaseOrder(orderId);
  const { data: companiesData } = useCompanies();
  const company = (Array.isArray(companiesData) ? companiesData as Company[] : []).find(item => item.id === order?.companyId);

  return (
    <Modal
      isOpen={!!orderId}
      onClose={onClose}
      size="xl"
      title={order ? `Orden de compra ${order.orderNumber}` : 'Orden de compra'}
      footer={order ? <PurchaseOrderActions order={order} layout="buttons" handlers={{ ...handlers, onView: undefined, onNavigate: onClose }} /> : undefined}
    >
      {isLoading && <div className="py-16 text-center text-sm text-gray-400">Cargando orden...</div>}
      {!isLoading && (isError || !order) && <div role="alert" className="py-16 text-center text-sm text-red-600">No se pudo cargar la orden de compra.</div>}
      {order && <OrderDetail order={order} company={company} onClose={onClose} />}
    </Modal>
  );
}

function OrderDetail({ order, company, onClose }: { order: PurchaseOrder; company?: Company; onClose: () => void }) {
  const money = (value: number) => formatMoney(value, order.currency);
  const dueDate = order.paymentForm !== 'CONTADO' && order.creditDays ? addDaysToDate(toDateInput(order.issueDate), order.creditDays) : '';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-lg font-bold text-primary-800">{order.orderNumber}</span>
        <PurchaseOrderStatusBadge status={order.status} />
        <span className="text-sm text-gray-500">Emitida el {formatOrderDate(order.issueDate, 'long')}</span>
      </div>
      {order.status === 'CANCELLED' && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-semibold">Orden anulada.</span> {order.cancelReason && <>Motivo: {order.cancelReason}</>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="Empresa que compra" icon={Building2}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item label="Razón social" wide>{company?.name}</Item>
            <Item label="RUC">{company?.ruc}</Item>
            <Item label="Dirección">{company?.address}</Item>
          </dl>
        </Section>
        <Section title="Proveedor" icon={UserRound}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item label="Razón social" wide>{order.supplier}</Item>
            <Item label="RUC">{order.supplierRuc}</Item>
            <Item label="Contacto">{order.supplierContact}</Item>
            <Item label="Teléfono">{order.supplierPhone}</Item>
            <Item label="Correo">{order.supplierEmail}</Item>
          </dl>
        </Section>
        <Section title="Fechas y moneda" icon={CalendarDays}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item label="Emisión">{formatOrderDate(order.issueDate)}</Item>
            <Item label="Validez de cotización">{order.quotationValidUntil && formatOrderDate(order.quotationValidUntil)}</Item>
            <Item label="Entrega esperada">{order.expectedDeliveryDate && formatOrderDate(order.expectedDeliveryDate)}</Item>
            <Item label="Moneda">{order.currency === 'USD' ? `Dólares${order.exchangeRate ? ` · T.C. ${order.exchangeRate}` : ''}` : 'Soles'}</Item>
          </dl>
        </Section>
        <Section title="Entrega y transporte" icon={MapPin}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item label="Lugar de entrega">{order.deliveryPlace}</Item>
            <Item label="Dirección de entrega">{order.deliveryAddress}</Item>
            <Item label="Transportista">{order.transport}</Item>
            <Item label="RUC transportista">{order.transportRuc}</Item>
            <Item label="Dirección del transportista" wide>{order.transportAddress}</Item>
          </dl>
        </Section>
        <Section title="Condiciones de pago" icon={CreditCard}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item label="Forma de pago">{paymentTermsLabel(order)}</Item>
            <Item label="Vencimiento estimado">{dueDate ? formatOrderDate(dueDate) : order.paymentForm === 'CONTADO' ? 'Al contado' : undefined}</Item>
            <Item label="Solicitado por">{order.requestedBy}</Item>
            <Item label="Aprobado por">{order.approvedByName}</Item>
          </dl>
        </Section>
        <Section title="Historial" icon={History}>
          <ol className="space-y-3">
            <HistoryEntry title="Creada" detail={<>{formatOrderMoment(order.createdAt)}{order.createdByName && <> · por {order.createdByName}</>}</>} />
            {order.approvedAt && <HistoryEntry tone="blue" title="Aprobada" detail={<>{formatOrderMoment(order.approvedAt)}{order.approvedByName && <> · por {order.approvedByName}</>}</>} />}
            {order.cancelledAt && <HistoryEntry tone="red" title="Anulada" detail={<>{formatOrderMoment(order.cancelledAt)}{order.cancelReason && <> · Motivo: {order.cancelReason}</>}</>} />}
            {order.convertedAt && (
              <HistoryEntry tone="primary" title="Convertida en compra" detail={<>
                {formatOrderMoment(order.convertedAt)}
                {order.convertedPurchaseId && <> · <Link to={`/purchases/${order.convertedPurchaseId}`} onClick={onClose} className="font-semibold text-primary-700 underline">Ver compra</Link></>}
              </>} />
            )}
            {!order.approvedAt && !order.cancelledAt && !order.convertedAt && order.updatedAt && order.updatedAt !== order.createdAt && (
              <HistoryEntry title="Última modificación" detail={formatOrderMoment(order.updatedAt)} />
            )}
          </ol>
        </Section>
      </div>

      <Section title={`Productos (${order.items.length})`} icon={Package}>
        <p className="mb-3 text-xs text-gray-500">{order.priceIncludesIgv ? 'Precios unitarios con IGV incluido.' : 'Precios unitarios sin IGV; el IGV se suma a los productos gravados.'}</p>
        {/* Phones: one card per product */}
        <ul className="space-y-2 sm:hidden">
          {order.items.map((item, index) => (
            <li key={`${item.productId}-${index}`} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
              <p className="text-sm font-semibold text-gray-800">{item.productName}</p>
              <p className="text-xs text-gray-500">{item.quantity} {item.unit || 'UND'} × {money(order.priceIncludesIgv ? item.unitPriceConIgv : item.unitPriceSinIgv)} · {TAX_TYPE_LABEL[item.taxType]}</p>
              <p className="mt-1 text-right text-sm font-semibold tabular-nums text-gray-800">{money(item.total)}</p>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-lg border border-gray-200 sm:block">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                <th scope="col" className="px-3 py-2 text-right">Cant.</th>
                <th scope="col" className="px-3 py-2 text-left">Unidad</th>
                <th scope="col" className="px-3 py-2 text-left">Descripción</th>
                <th scope="col" className="px-3 py-2 text-right">P. unit.</th>
                <th scope="col" className="px-3 py-2 text-right">Base</th>
                <th scope="col" className="px-3 py-2 text-right">IGV</th>
                <th scope="col" className="px-3 py-2 text-right">Importe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {order.items.map((item, index) => (
                <tr key={`${item.productId}-${index}`}>
                  <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                  <td className="px-3 py-2">{item.unit || 'UND'}</td>
                  <td className="px-3 py-2"><span className="font-medium text-gray-800">{item.productName}</span>{item.taxType !== 'GRAVADO' && <span className="block text-xs text-amber-700">{TAX_TYPE_LABEL[item.taxType]}</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(order.priceIncludesIgv ? item.unitPriceConIgv : item.unitPriceSinIgv)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(item.subtotal)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(item.igv)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2 text-xs text-gray-600 md:max-w-md">
            <p><span className="font-semibold">Son: </span>{numberToWords(order.total, order.currency)}</p>
            <p>{order.notes ? <><span className="font-semibold text-gray-700">Observaciones: </span><span className="whitespace-pre-line">{order.notes}</span></> : 'Sin observaciones.'}</p>
          </div>
          <dl className="w-full space-y-1.5 text-sm md:w-64">
            <div className="flex justify-between text-gray-600"><dt>Subtotal</dt><dd className="tabular-nums">{money(order.subtotal)}</dd></div>
            <div className="flex justify-between text-gray-600"><dt>IGV (18%)</dt><dd className="tabular-nums">{money(order.igv)}</dd></div>
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-primary-800"><dt>Total</dt><dd className="tabular-nums">{money(order.total)}</dd></div>
          </dl>
        </div>
      </Section>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <p className="mb-1.5 font-bold uppercase tracking-wide">Condiciones de entrega</p>
        <ol className="list-decimal space-y-1 pl-4">{PURCHASE_ORDER_CONDITIONS.map(condition => <li key={condition}>{condition}</li>)}</ol>
      </div>
    </div>
  );
}

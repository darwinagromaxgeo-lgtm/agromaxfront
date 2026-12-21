import type { PurchaseOrderStatus } from '../../../shared/types';
import { PURCHASE_ORDER_STATUS } from '../utils/purchaseOrderLabels';

export function PurchaseOrderStatusBadge({ status, className = '' }: { status: PurchaseOrderStatus; className?: string }) {
  const meta = PURCHASE_ORDER_STATUS[status] || { label: status, className: 'bg-gray-100 text-gray-700' };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.className} ${className}`.trim()}>
      {meta.label}
    </span>
  );
}

import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Company, PurchaseOrder } from '../../../shared/types';
import { useCompanies } from '../../companies/hooks/useCompanies';

/** Downloads the A4 order. pdfmake is loaded only when the first PDF is requested. */
export function usePurchaseOrderPdf() {
  const { data: companies } = useCompanies();
  const [busyId, setBusyId] = useState<string | null>(null);
  const download = async (order: PurchaseOrder) => {
    if (busyId) return;
    setBusyId(order.id);
    try {
      const company = (Array.isArray(companies) ? companies as Company[] : []).find(item => item.id === order.companyId);
      const { downloadPurchaseOrderPdf } = await import('../utils/purchaseOrderPdf');
      await downloadPurchaseOrderPdf({ order, company });
    } catch {
      toast.error('No se pudo generar el PDF de la orden');
    } finally {
      setBusyId(null);
    }
  };
  return { download, busyId };
}

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ClipboardCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Company, Product, PurchaseOrder } from '../../../shared/types';
import { useAuth } from '../../../app/providers/AuthProvider';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useUnsavedChanges } from '../../../shared/hooks/useUnsavedChanges';
import { getTodayDateString } from '../../../shared/utils/date.util';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { useProducts } from '../../products/hooks/useProducts';
import { useCreatePurchaseOrder, usePurchaseOrder, useUpdatePurchaseOrder } from '../hooks/usePurchaseOrders';
import {
  emptyOrderForm, formAmounts, orderFormToPayload, orderToForm, validateOrderForm, type OrderFormState,
} from '../utils/purchaseOrderForm';
import { canEditOrder, formatMoney } from '../utils/purchaseOrderLabels';
import { CompanySection } from '../components/form/CompanySection';
import { SupplierSection } from '../components/form/SupplierSection';
import { DatesCurrencySection } from '../components/form/DatesCurrencySection';
import { DeliverySection } from '../components/form/DeliverySection';
import { PaymentTermsSection } from '../components/form/PaymentTermsSection';
import { ItemsSection } from '../components/form/ItemsSection';
import { NotesSection } from '../components/form/NotesSection';

function Header({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex items-start gap-3">
      <Link to="/purchase-orders" className="mt-0.5 rounded-lg p-2 text-gray-600 hover:bg-gray-100" title="Volver" aria-label="Volver a órdenes de compra">
        <ArrowLeft size={18} aria-hidden="true" />
      </Link>
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-xs text-gray-500"><ClipboardCheck size={12} aria-hidden="true" /> Órdenes de compra</div>
        <h1 className="text-2xl font-bold text-gray-800">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function PurchaseOrderFormPage() {
  const { id } = useParams<{ id: string }>();
  const { data: order, isLoading, isError } = usePurchaseOrder(id);
  if (!id) return <PurchaseOrderForm />;
  if (isLoading) return <div className="py-16 text-center text-sm text-gray-400">Cargando orden...</div>;
  if (isError || !order) {
    return <div><Header title="Orden no encontrada" /><p className="text-sm text-gray-600">No se pudo cargar la orden. <Link to="/purchase-orders" className="font-medium text-primary-700 underline">Volver a la lista</Link></p></div>;
  }
  if (!canEditOrder(order)) {
    return <div><Header title={`Orden ${order.orderNumber}`} /><p className="text-sm text-gray-600">Esta orden ya no se puede editar porque está {order.status === 'CANCELLED' ? 'anulada' : 'convertida en compra'}. <Link to={`/purchase-orders?view=${order.id}`} className="font-medium text-primary-700 underline">Ver la orden</Link></p></div>;
  }
  return <PurchaseOrderForm key={order.id} order={order} />;
}

function PurchaseOrderForm({ order }: { order?: PurchaseOrder }) {
  const navigate = useNavigate();
  const { user, selectedBranch } = useAuth();
  const { data: companiesData } = useCompanies();
  const { data: productsData } = useProducts({ limit: 9999 });
  const createOrder = useCreatePurchaseOrder();
  const updateOrder = useUpdatePurchaseOrder();
  const [form, setForm] = useState<OrderFormState>(() => order ? orderToForm(order) : emptyOrderForm({
    issueDate: getTodayDateString(), companyId: selectedBranch?.defaultCompanyId, requestedBy: user?.fullName,
  }));
  // The company may be auto-selected after loading; only the user's own edits count as unsaved work.
  const snapshot = (value: OrderFormState) => JSON.stringify({ ...value, companyId: order ? value.companyId : '' });
  const [baseline] = useState(() => snapshot(form));
  const [saved, setSaved] = useState(false);
  const [confirmApproved, setConfirmApproved] = useState(false);

  // Only companies enabled in the active branch can buy (the API rejects the others).
  const companies = useMemo(() => {
    const all: Company[] = Array.isArray(companiesData) ? companiesData : [];
    const enabled = selectedBranch?.companyIds?.length ? selectedBranch.companyIds : null;
    return all.filter(company => company.id === order?.companyId || (company.isActive !== false && (!enabled || enabled.includes(company.id))));
  }, [companiesData, selectedBranch?.companyIds, order?.companyId]);
  useEffect(() => {
    if (!order && !form.companyId && companies.length === 1) setForm(current => ({ ...current, companyId: companies[0].id }));
  }, [companies, order, form.companyId]);

  const products: Product[] = productsData?.data || [];
  const knownNames = useMemo(() => Object.fromEntries((order?.items || []).map(item => [item.productId, item.productName])), [order]);
  const company = companies.find(item => item.id === form.companyId);
  const total = formAmounts(form).total;
  const saving = createOrder.isPending || updateOrder.isPending;
  useUnsavedChanges(!saved && snapshot(form) !== baseline, 'La orden de compra todavía no se guardó.');

  const patch = (changes: Partial<OrderFormState>) => setForm(current => ({ ...current, ...changes }));

  const save = async () => {
    const payload = orderFormToPayload(form);
    try {
      const result = order ? await updateOrder.mutateAsync({ id: order.id, data: payload }) : await createOrder.mutateAsync(payload);
      setSaved(true);
      setConfirmApproved(false);
      navigate(result?.id ? `/purchase-orders?view=${result.id}` : '/purchase-orders');
    } catch { /* the hook shows the error; the form keeps its data */ }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const error = validateOrderForm(form);
    if (error) { toast.error(error); return; }
    if (order?.status === 'APPROVED') { setConfirmApproved(true); return; }
    void save();
  };

  return (
    <div className="pb-32 lg:pb-24">
      <Header title={order ? `Editar ${order.orderNumber}` : 'Nueva orden de compra'}>
        <p className="mt-0.5 text-sm text-gray-500">La orden no mueve stock, caja ni cuentas por pagar hasta que se convierte en compra.</p>
      </Header>
      {order?.status === 'APPROVED' && (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <p>Esta orden ya está <strong>aprobada</strong>. Si guardas cambios volverá a quedar <strong>pendiente</strong> y tendrá que aprobarse de nuevo.</p>
        </div>
      )}

      <form onSubmit={submit} noValidate className="space-y-5">
        <CompanySection companies={companies} value={form.companyId} onChange={(companyId) => patch({ companyId })} />
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <SupplierSection value={form} onChange={patch} />
          <DatesCurrencySection value={form} onChange={patch} />
          <DeliverySection value={form} onChange={patch} companyAddress={company?.address} />
          <PaymentTermsSection value={form} onChange={patch} />
        </div>
        <ItemsSection value={form} onChange={patch} products={products} knownNames={knownNames} />
        <NotesSection value={form} onChange={patch} />

        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-gray-200 bg-white px-4 pb-7 pt-3 lg:pb-3 shadow-[0_-2px_8px_rgba(0,0,0,0.04)] lg:bottom-0 lg:left-64 lg:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-xs text-gray-500 sm:text-left">
              {form.items.length} producto{form.items.length === 1 ? '' : 's'} · Total <span className="font-semibold text-gray-800">{formatMoney(total, form.currency)}</span>
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Link to={order ? `/purchase-orders?view=${order.id}` : '/purchase-orders'} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancelar</Link>
              <button type="submit" disabled={saving} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary-600 px-6 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? 'Guardando...' : order ? 'Guardar cambios' : 'Guardar orden'}
              </button>
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        isOpen={confirmApproved}
        title="La orden volverá a pendiente"
        message={<>La orden <strong>{order?.orderNumber}</strong> está aprobada. Al guardar los cambios quedará <strong>pendiente de aprobación</strong> otra vez.</>}
        confirmLabel="Guardar y dejar pendiente"
        tone="primary"
        loading={saving}
        loadingLabel="Guardando..."
        onConfirm={() => void save()}
        onCancel={() => setConfirmApproved(false)}
      />
    </div>
  );
}

import { SelectField } from '../../../shared/components/SelectField';
import { restrictedBillingProducts } from '../../../shared/utils/productBilling';
import { useUnsavedChanges } from '../../../shared/hooks/useUnsavedChanges';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useProducts } from '../../products/hooks/useProducts';
import { useCategories } from '../../categories/hooks/useCategories';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { useClients } from '../../clients/hooks/useClients';
import { usePriceTiers } from '../../price-tiers/hooks/usePriceTiers';
import { usePaymentMethods } from '../../payment-methods/hooks/usePaymentMethods';
import { useCreateSale } from '../../sales/hooks/useSales';
import { useCreateQuote, useQuote, useConvertQuote } from '../../quotes/hooks/useQuotes';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePOSStock } from '../hooks/usePOSStock';
import { Banknote, Smartphone, ArrowLeftRight, Wallet, Printer, Search, Plus, Minus, Trash2, Package, X, ShoppingCart, CreditCard, User, Pencil, Tag, ScrollText, Landmark, ChevronDown, LayoutGrid, List, AlertTriangle, RefreshCw, Lock, Unlink, SlidersHorizontal, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Product, ProductPrice, Category, Company, Client, PriceTier, PaymentMethod, CreditAccount, ProductLot, Sale } from '../../../shared/types';
import { productLotService } from '../../stock/services/productLotService';
import { useOpenClientCredits } from '../../credits/hooks/useCredits';
import { useAuth } from '../../../app/providers/AuthProvider';
import { billingService } from '../../billing/services/billingService';
import type { BillingDocument, BillingParty } from '../../billing/types';
import { BillingRecipientForm } from '../../billing/components/BillingRecipientForm';
import { BillingPreviewModal } from '../../billing/components/BillingPreviewModal';
import type { BillingPrintDocument } from '../../billing/utils/printTypes';
import { recipientFormError, recipientFormFromParty, recipientParty, type RecipientFormState } from '../../billing/utils/recipientForm';
import { saleNoteDocument } from '../../sales/utils/saleNoteDocument';
import { CheckoutBillingResult } from '../components/CheckoutBillingResult';
import { checkoutDocuments, emitCheckoutDocuments } from '../services/posBilling';
import { CheckoutClientForm } from '../components/CheckoutClientForm';
import { checkoutTotal, creditCheckout } from '../utils/creditCheckout';
import { AmountInput } from '../components/AmountInput';
import { CheckoutClientPicker } from '../components/CheckoutClientPicker';
import { useDialogBehavior } from '../../../shared/hooks/useDialogBehavior';
import { can } from '../../../shared/utils/permissions';
import { PickerSelect } from '../../../shared/components/PickerSelect';

type VoucherChoice = 'NONE' | 'BOLETA' | 'FACTURA';
/** Quick names for a new credit account: shops usually track credit per crop campaign. */
const CROP_SUGGESTIONS = ['Arroz', 'Maíz', 'Caña', 'Espárrago', 'Palta', 'Papa'];
/** Icon and color for a payment method, recognised by its configured name. */
function methodLook(name: string) {
  const text = name.toLowerCase();
  if (/efectivo|cash|contado/.test(text)) return { icon: Banknote, color: 'bg-green-600' };
  if (/yape/.test(text)) return { icon: Smartphone, color: 'bg-purple-600' };
  if (/plin/.test(text)) return { icon: Smartphone, color: 'bg-cyan-600' };
  if (/transfer|dep[oó]sito|banco|cuenta/.test(text)) return { icon: ArrowLeftRight, color: 'bg-blue-600' };
  if (/tarjeta|visa|master|pos|card/.test(text)) return { icon: CreditCard, color: 'bg-slate-700' };
  return { icon: Wallet, color: 'bg-gray-500' };
}
const voucherStorageKey = (branchId?: string) => `agromax.pos.voucher.${branchId || ''}`;
/** Each branch keeps the last document type it chose, so a shop that always issues boletas doesn't reselect it. */
function rememberedVoucher(branchId?: string): VoucherChoice {
  try { const value = localStorage.getItem(voucherStorageKey(branchId)); return value === 'BOLETA' || value === 'FACTURA' ? value : 'NONE'; }
  catch { return 'NONE'; }
}

const IGV_RATE = 0.18;

function getPaymentMethodColors(name: string, selected: boolean): string {
  const n = name.toLowerCase();
  if (n.includes('yape'))
    return selected
      ? 'bg-purple-800 text-white border-purple-800'
      : 'bg-white text-gray-600 border-gray-200 hover:border-purple-600';
  if (n.includes('plin'))
    return selected
      ? 'bg-cyan-700 text-white border-cyan-700'
      : 'bg-white text-gray-600 border-gray-200 hover:border-cyan-500';
  if (n.includes('transferencia'))
    return selected
      ? 'bg-indigo-600 text-white border-indigo-600'
      : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-400';
  return selected
    ? 'bg-primary-600 text-white border-primary-600'
    : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300';
}

interface CartItem {
  productId: string;
  name: string;
  unit: string;
  taxType?: 'GRAVADO' | 'EXONERADO' | 'INAFECTO';
  billingEnabled?: boolean;
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
  tierOverride?: string;    // if set, uses this tier instead of global
  isCustomPrice?: boolean;  // true = manually edited, don't re-resolve
  lotId?: string;
  lotNumber?: string;
  expirationDate?: string;
  lotCurrentQty?: number;   // stock cap for this specific lot
}

const cartTaxType = (value?: string): NonNullable<CartItem['taxType']> => value === 'EXONERADO' || value === 'INAFECTO' ? value : 'GRAVADO';

function resolvePrice(product: Product, tierId: string, companyId: string, branchId?: string): number | undefined {
  if (!product.prices?.length) return undefined;
  const branchCompany = product.prices.find((p: ProductPrice) => p.priceTierId === tierId && p.branchId === branchId && p.companyId === companyId);
  if (branchCompany) return branchCompany.price;
  const branchGlobal = product.prices.find((p: ProductPrice) => p.priceTierId === tierId && p.branchId === branchId && !p.companyId);
  if (branchGlobal) return branchGlobal.price;
  const byCompany = product.prices.find((p: ProductPrice) =>
    p.priceTierId === tierId && p.companyId === companyId && !p.branchId,
  );
  if (byCompany) return byCompany.price;
  const global = product.prices.find((p: ProductPrice) =>
    p.priceTierId === tierId && !p.companyId && !p.branchId,
  );
  return global?.price;
}

const BROWSE_LIMIT = 24;

/** Fecha local (YYYY-MM-DD) desplazada `days` días; evita el corrimiento de toISOString(). */
function localDay(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Base imponible e IGV de precios con IGV incluido; exonerado/inafecto no llevan IGV. */
function taxBreakdown(lines: { subtotal: number; taxType?: string; taxRate?: number }[], total: number) {
  const baseCents = lines.reduce((sum, item) => sum + (item.taxType === 'GRAVADO' ? Math.round(Math.round(item.subtotal * 100) / (1 + (item.taxRate ?? IGV_RATE))) : Math.round(item.subtotal * 100)), 0);
  const base = baseCents / 100;
  return { base, tax: Math.round((total - base) * 100) / 100 };
}

/** Montos rápidos de efectivo recibido a partir del total. */
function quickCashAmounts(total: number): number[] {
  if (total <= 0) return [];
  const steps = [Math.ceil(total), Math.ceil(total / 10) * 10, Math.ceil(total / 20) * 20, Math.ceil(total / 50) * 50, Math.ceil(total / 100) * 100, Math.ceil(total / 200) * 200];
  return [...new Set(steps)].filter(value => value > total + 0.009).slice(0, 4);
}

export function POSPage() {
  const { selectedBranch, user } = useAuth();
  const canChangePrice = can(user, 'changePrices');
  const canSellOnCredit = can(user, 'sellOnCredit');
  const queryClient = useQueryClient();
  // Estados de búsqueda/paginación (antes del query para usarlos como params)
  const [categoryId, setCategoryId] = useState<string>('');
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [ingredientFilter, setIngredientFilter] = useState('');
  const [controlFilter, setControlFilter] = useState('');
  const [browsePage, setBrowsePage] = useState(1);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [debouncedIngredient, setDebouncedIngredient] = useState('');
  const [debouncedControl, setDebouncedControl] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedIngredient(ingredientFilter.trim()), 350);
    return () => clearTimeout(t);
  }, [ingredientFilter]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedControl(controlFilter.trim()), 350);
    return () => clearTimeout(t);
  }, [controlFilter]);
  useEffect(() => { setBrowsePage(1); }, [debouncedSearch, debouncedIngredient, debouncedControl, categoryId, selectedParentId]);

  const isSearching = !!(debouncedSearch || debouncedIngredient || debouncedControl);
  // When a parent category is expanded and "Todas" is selected (categoryId=''), fetch all products
  // and filter client-side to include parent + all its subcategories.
  const isBrowsingAllSubs = !!(selectedParentId && !categoryId);
  const isWideSearch = isSearching || isBrowsingAllSubs;

  const { data: productsData, isFetching: productsFetching, refetch: refetchProducts } = useProducts(
    isWideSearch
      ? { sellableOnly: true, search: debouncedSearch || undefined, activeIngredient: debouncedIngredient || undefined, control: debouncedControl || undefined, category: categoryId || undefined, limit: 500 }
      : { sellableOnly: true, page: browsePage, limit: BROWSE_LIMIT, category: categoryId || (selectedParentId || undefined) },
    { placeholderData: (prev: any) => prev },
  );
  const { data: categoriesData } = useCategories();
  const { data: companiesData } = useCompanies();
  const { data: clientsData } = useClients({ limit: 500 });
  const { data: priceTiers } = usePriceTiers();
  const { data: paymentMethodsData } = usePaymentMethods();
  const createSale = useCreateSale();

  const products: Product[] = useMemo(() => {
    const raw: any = productsData;
    const list: Product[] = Array.isArray(raw) ? raw : raw?.data || [];
    return list.filter((p) => p.isActive && p.catalogStatus !== 'PENDING_REVIEW' && p.taxType !== 'PENDIENTE');
  }, [productsData]);

  const totalProducts: number = useMemo(() => {
    const raw: any = productsData;
    return Array.isArray(raw) ? raw.length : (raw?.total ?? 0);
  }, [productsData]);

  const totalPages = isWideSearch ? 1 : Math.ceil(totalProducts / BROWSE_LIMIT);

  const categories: Category[] = useMemo(() => {
    const list: Category[] = Array.isArray(categoriesData) ? categoriesData : [];
    return list.filter((c) => c.isActive);
  }, [categoriesData]);

  const topLevel = useMemo(() => categories.filter(c => !c.parentId), [categories]);
  const subsByParent = useMemo(() => {
    const map: Record<string, Category[]> = {};
    categories.forEach(c => {
      if (c.parentId) {
        if (!map[c.parentId]) map[c.parentId] = [];
        map[c.parentId].push(c);
      }
    });
    return map;
  }, [categories]);

  const companies: Company[] = useMemo(() => {
    const list: Company[] = Array.isArray(companiesData) ? companiesData : [];
    const allowedIds = selectedBranch?.companyIds || [];
    return list.filter((company) =>
      company.isActive
      && (allowedIds.length === 0 || allowedIds.includes(company.id)),
    );
  }, [companiesData, selectedBranch]);

  const [checkoutClients, setCheckoutClients] = useState<Client[]>([]);
  const [showNewClient, setShowNewClient] = useState(false);
  const clients: Client[] = useMemo(() => {
    const raw: any = clientsData;
    const list: Client[] = Array.isArray(raw) ? raw : raw?.data || [];
    return [...new Map([...list, ...checkoutClients].filter(c => c.isActive && c.branchId === selectedBranch?.id).map(c => [c.id, c])).values()];
  }, [clientsData, checkoutClients, selectedBranch?.id]);

  const tiers: PriceTier[] = useMemo(() => {
    const list: PriceTier[] = Array.isArray(priceTiers) ? priceTiers : [];
    return list.filter((t) => t.isActive).sort((a, b) => (a.priority || 0) - (b.priority || 0));
  }, [priceTiers]);

  const paymentMethods: PaymentMethod[] = useMemo(() => {
    const raw: any = paymentMethodsData;
    const list: PaymentMethod[] = Array.isArray(raw) ? raw : raw?.data || [];
    return list.filter((p) => p.isActive);
  }, [paymentMethodsData]);

  const [companyId, setCompanyId] = useState<string>('');
  const [tierId, setTierId] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  useUnsavedChanges(cart.length > 0, 'Hay productos en el carrito del POS que se perderán.');
  const [showCheckout, setShowCheckout] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [infoProductId, setInfoProductId] = useState<string | null>(null);
  const [quoteClientId, setQuoteClientId] = useState('');
  const [quoteClientName, setQuoteClientName] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState(() => localDay(15));
  const [showFilters, setShowFilters] = useState(false);
  const [quoteNotes, setQuoteNotes] = useState('');
  const createQuote = useCreateQuote();
  const convertQuote = useConvertQuote();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fromQuoteId = searchParams.get('fromQuote') || '';
  const { data: preloadedQuote } = useQuote(fromQuoteId);
  const { data: allProductsData } = useProducts({ limit: 9999, sellableOnly: true }, { enabled: !!fromQuoteId } as any);
  const allProducts: Product[] = useMemo(() => {
    if (!fromQuoteId) return products;
    const raw: any = allProductsData;
    const list: Product[] = Array.isArray(raw) ? raw : raw?.data || [];
    return list.filter((p) => p.isActive && p.catalogStatus !== 'PENDING_REVIEW' && p.taxType !== 'PENDIENTE');
  }, [fromQuoteId, allProductsData, products]);
  const [sourceQuoteId, setSourceQuoteId] = useState<string>('');
  const [sourceQuoteNumber, setSourceQuoteNumber] = useState<string>('');
  // Cotizaciones ya cargadas en esta visita: evita que el carrito se vuelva a llenar
  // mientras el parámetro ?fromQuote todavía está en la URL (tras convertir o desvincular).
  const handledQuoteRef = useRef<string>('');
  const quoteLocked = !!sourceQuoteId;
  const [clientId, setClientId] = useState<string>('');
  const [voucherType, setVoucherType] = useState<VoucherChoice>(() => rememberedVoucher(selectedBranch?.id));
  useEffect(() => { setVoucherType(rememberedVoucher(selectedBranch?.id)); }, [selectedBranch?.id]);
  const [recipient, setRecipient] = useState<RecipientFormState>(() => recipientFormFromParty());
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const checkoutLock = useRef(false);
  const [checkoutResult, setCheckoutResult] = useState<{ sale: Sale; voucherType: 'NONE' | 'BOLETA' | 'FACTURA'; receiver?: BillingParty; documents: BillingDocument[]; error?: string; note?: BillingPrintDocument; cashReceived?: number; change?: number } | null>(null);
  const [printPreview, setPrintPreview] = useState<BillingPrintDocument | null>(null);
  const billingConnection = useQuery({ queryKey: ['billing-connection', selectedBranch?.id], queryFn: billingService.status, enabled: showCheckout && voucherType !== 'NONE', retry: false, staleTime: 15_000 });
  const fiscalStatus = billingConnection.data;
  const issuerMatchesCompany = !!fiscalStatus?.issuerRuc && fiscalStatus.issuerRuc === companies.find(company => company.id === companyId)?.ruc;
  const restrictedProducts = restrictedBillingProducts(cart, allProducts);
  const productBillingError = restrictedProducts.length ? `Solo nota de venta: ${[...new Set(restrictedProducts.map(item => item.name))].join(', ')}. Estos productos no están habilitados para boletas ni facturas.` : undefined;
  const fiscalBlockReason = productBillingError || (!fiscalStatus
    ? billingConnection.isFetching ? 'Comprobando facturador…' : 'No se pudo conectar con el facturador. Vuelve a comprobar la conexión.'
    : !fiscalStatus.ready ? fiscalStatus.message
    : !issuerMatchesCompany ? `Selecciona la empresa del RUC ${fiscalStatus.issuerRuc} en el POS. El facturador está configurado para ese emisor.`
    : !fiscalStatus.supportedDocumentTypes.includes(voucherType === 'FACTURA' ? 'FACTURA' : 'BOLETA')
      ? voucherType === 'BOLETA' && fiscalStatus.message.includes('resumen diario')
        ? `Boleta ${fiscalStatus.series?.BOLETA || ''}: envío pendiente. La serie ya está configurada; falta coordinar la numeración de los resúmenes RC con el otro software del RUC.`
        : fiscalStatus.message
      : undefined);
  const fiscalReady = !fiscalBlockReason;
  const canSwitchToFactura = !productBillingError && voucherType === 'BOLETA' && fiscalStatus?.ready && issuerMatchesCompany && fiscalStatus.supportedDocumentTypes.includes('FACTURA');
  const selectedParty = (id: string) => { const client = clients.find(item => item.id === id); const number = client?.documentNumber || ''; return client ? { name: client.name, documentType: (number.length === 11 ? 'RUC' : number.length === 8 ? 'DNI' : 'UNIDENTIFIED') as BillingParty['documentType'], documentNumber: number || undefined, address: client.address, email: client.email } : undefined; };
  const selectCheckoutClient = (client: Client | undefined) => {
    setClientId(client?.id || '');
    setCreditAccountId('new');
    setCreditName('');
    if (voucherType !== 'NONE') {
      const number = client?.documentNumber || '';
      setRecipient(recipientFormFromParty(client ? { name: client.name, documentType: number.length === 11 ? 'RUC' : number.length === 8 ? 'DNI' : 'UNIDENTIFIED', documentNumber: number || undefined, address: client.address, email: client.email } : undefined, voucherType));
    }
  };
  const chooseVoucher = (value: 'NONE' | 'BOLETA' | 'FACTURA') => { if (value !== 'NONE' && productBillingError) { toast.error(productBillingError); return; } setVoucherType(value); try { localStorage.setItem(voucherStorageKey(selectedBranch?.id), value); } catch { /* private mode */ } if (value !== 'NONE') setRecipient(recipientFormFromParty(selectedParty(clientId), value)); };
  const closeCheckout = () => { if (checkoutBusy) return; setShowCheckout(false); setCheckoutResult(null); };
  /** Closes the finished sale and leaves the cursor in the product search for the next customer. */
  const startNewSale = () => { if (checkoutBusy) return; closeCheckout(); setTimeout(() => searchRef.current?.focus(), 0); };
  const billingError = (error: any) => { const message = error?.response?.data?.message; return Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : error?.message || 'No se pudo confirmar la emisión. Actualiza su resultado.'; };
  const updateResultDocuments = (documents: BillingDocument[]) => {
    setCheckoutResult(previous => previous ? { ...previous, documents } : previous);
    void queryClient.invalidateQueries({ queryKey: ['sales-billing'] });
    void queryClient.invalidateQueries({ queryKey: ['billing'] });
  };
  const continueEmission = async () => {
    if (checkoutLock.current || !checkoutResult || !checkoutResult.receiver || checkoutResult.voucherType === 'NONE') return;
    checkoutLock.current = true; setCheckoutBusy(true);
    try { await emitCheckoutDocuments(checkoutResult.sale.id, checkoutResult.voucherType, checkoutResult.receiver, updateResultDocuments, !checkoutResult.sale.isCredit, checkoutResult.sale.total); setCheckoutResult(previous => previous ? { ...previous, error: undefined } : previous); }
    catch (error) { const documents = await checkoutDocuments(checkoutResult.sale.id).catch(() => checkoutResult.documents); setCheckoutResult(previous => previous ? { ...previous, documents, error: billingError(error) } : previous); }
    finally { checkoutLock.current = false; setCheckoutBusy(false); }
  };
  const refreshEmission = async () => {
    if (!checkoutResult || checkoutLock.current) return; checkoutLock.current = true; setCheckoutBusy(true);
    try { const documents = await checkoutDocuments(checkoutResult.sale.id); updateResultDocuments(await Promise.all(documents.map(document => document.status === 'PENDING' ? billingService.checkStatus(document.id) : document))); }
    catch (error) { toast.error(billingError(error)); }
    finally { checkoutLock.current = false; setCheckoutBusy(false); }
  };
  const [paymentMethodId, setPaymentMethodId] = useState<string>('');
  const [splitPayments, setSplitPayments] = useState<{ paymentMethodId: string; amount: number }[]>([]);
  const [isCredit, setIsCredit] = useState(false);
  const [creditAccountId, setCreditAccountId] = useState<string>('new');
  const [creditName, setCreditName] = useState('');
  const [hasInitialPayment, setHasInitialPayment] = useState(false);
  const [initialPaymentAmount, setInitialPaymentAmount] = useState('');
  const [initialPaymentMethodId, setInitialPaymentMethodId] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const catRowRef = useRef<HTMLDivElement>(null);
  const subRowRef = useRef<HTMLDivElement>(null);

  // Loaded for any chosen client, so the cashier sees their debt even when selling for cash.
  const { data: openCredits } = useOpenClientCredits(clientId);
  const [editRecipient, setEditRecipient] = useState(false);

  const { data: stockList, refetch: refetchStock, isFetching: stockFetching, isLoading: stockLoading } = usePOSStock(companyId, selectedBranch?.id);

  const [lotSelectorProduct, setLotSelectorProduct] = useState<Product | null>(null);
  const [pendingLotId, setPendingLotId] = useState<string>('');

  const { data: productLotsData, isLoading: lotsLoading } = useQuery({
    queryKey: ['product-lots', companyId, lotSelectorProduct?.id],
    queryFn: () => productLotService.getByCompany(companyId, lotSelectorProduct!.id),
    enabled: !!lotSelectorProduct && !!companyId,
  });
  const productLots: ProductLot[] = useMemo(() => {
    return Array.isArray(productLotsData) ? productLotsData : [];
  }, [productLotsData]);

  const pendingLot = productLots.find(l => l.id === pendingLotId) ?? null;
  const pendingLotExpired = pendingLot?.expirationDate
    ? new Date(pendingLot.expirationDate) < new Date()
    : false;

  const stockByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    const list: any[] = Array.isArray(stockList) ? stockList : (stockList as any)?.data || [];
    list.forEach((s) => {
      const pid = s.productId || s.product?.id || s.product?._id || s.product;
      if (pid) map[String(pid)] = s.quantity;
    });
    return map;
  }, [stockList]);

  // Preload cart from quote (if ?fromQuote=... param)
  useEffect(() => {
    if (!preloadedQuote || !allProducts.length || handledQuoteRef.current === preloadedQuote.id) return;
    handledQuoteRef.current = preloadedQuote.id;
    if (preloadedQuote.status === 'CONVERTED' || preloadedQuote.status === 'REJECTED') {
      toast.error('Esta cotización ya no puede convertirse');
      navigate('/quotes');
      return;
    }
    if (preloadedQuote.companyId) setCompanyId(preloadedQuote.companyId);
    if (preloadedQuote.clientId) setClientId(preloadedQuote.clientId);
    const items: CartItem[] = preloadedQuote.items.map((i: any) => {
      const p = allProducts.find(pr => pr.id === i.productId);
      return {
        productId: i.productId,
        name: p?.name || '—',
        unit: p?.unit || '',
        taxType: cartTaxType(p?.taxType),
        billingEnabled: p?.billingEnabled ?? i.billingEnabled,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        tierOverride: i.priceTier,
        isCustomPrice: true,
      };
    });
    setCart(items);
    setSourceQuoteId(preloadedQuote.id);
    setSourceQuoteNumber(preloadedQuote.quoteNumber || '');
    toast.success(`Cotización ${preloadedQuote.quoteNumber} cargada`);
  }, [preloadedQuote, allProducts, navigate]);
  useEffect(() => { if (!fromQuoteId) handledQuoteRef.current = ''; }, [fromQuoteId]);

  const blockedByQuote = () => {
    if (!quoteLocked) return false;
    toast.error('El carrito está bloqueado por la cotización. Desvincúlala para modificarlo.');
    return true;
  };
  const unlinkQuote = () => {
    setSearchParams({});
    setSourceQuoteId('');
    setSourceQuoteNumber('');
    if (!canChangePrice) {
      // Sin permiso para precios manuales: se vuelven a usar los precios configurados.
      setCart(prev => prev.map(item => {
        const product = allProducts.find(p => p.id === item.productId);
        const price = product ? resolvePrice(product, item.tierOverride || tierId, companyId, selectedBranch?.id) : undefined;
        return price == null ? item : { ...item, unitPrice: price, isCustomPrice: false };
      }));
    }
    toast.success('Cotización desvinculada: ahora es una venta normal y puedes editar el carrito');
  };

  // Defaults once data loads
  useEffect(() => {
    if (!companyId && companies.length) setCompanyId(companies[0].id);
  }, [companies, companyId]);
  useEffect(() => {
    if (!tierId && tiers.length) setTierId(tiers[0].id);
  }, [tiers, tierId]);
  useEffect(() => {
    if (!paymentMethodId && paymentMethods.length) setPaymentMethodId(paymentMethods[0].id);
  }, [paymentMethods, paymentMethodId]);

  // Keyboard shortcut: Ctrl+K focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Scroll horizontal con rueda del ratón — fila de categorías padre
  useEffect(() => {
    const el = catRowRef.current;
    if (!el) return;
    const fn = (e: WheelEvent) => { if (!e.deltaY) return; e.preventDefault(); el.scrollLeft += e.deltaY; };
    el.addEventListener('wheel', fn, { passive: false });
    return () => el.removeEventListener('wheel', fn);
  }, []);

  // Scroll horizontal con rueda — fila de subcategorías (se re-ejecuta cuando aparece/desaparece)
  useEffect(() => {
    const el = subRowRef.current;
    if (!el) return;
    const fn = (e: WheelEvent) => { if (!e.deltaY) return; e.preventDefault(); el.scrollLeft += e.deltaY; };
    el.addEventListener('wheel', fn, { passive: false });
    return () => el.removeEventListener('wheel', fn);
  }, [selectedParentId]);

  // Re-resolve prices when global tier or company changes (only non-custom, non-override items)
  useEffect(() => {
    if (!tierId || !companyId || cart.length === 0) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.isCustomPrice) return item;
        const effectiveTier = item.tierOverride || tierId;
        const product = products.find((p) => p.id === item.productId);
        if (!product) return item;
        const price = resolvePrice(product, effectiveTier, companyId, selectedBranch?.id);
        if (price == null || price === item.unitPrice) return item;
        return { ...item, unitPrice: price };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tierId, companyId]);

  const filteredProducts = useMemo(() => {
    if (isBrowsingAllSubs) {
      const validIds = new Set([selectedParentId, ...(subsByParent[selectedParentId] || []).map((s) => s.id)]);
      return products.filter((p) => p.categoryId && validIds.has(p.categoryId));
    }
    return products;
  }, [products, isBrowsingAllSubs, selectedParentId, subsByParent]);

  const cartQty = (productId: string) => cart.find((i) => i.productId === productId)?.quantity || 0;

  const addToCart = (product: Product) => {
    if (blockedByQuote()) return;
    if (!companyId) { toast.error('Selecciona una empresa'); return; }
    if (!tierId) { toast.error('Selecciona un rango de precio'); return; }
    const price = resolvePrice(product, tierId, companyId, selectedBranch?.id);
    if (price == null) { toast.error(`Sin precio configurado para ${product.name}`); return; }

    if (product.tracksLot) {
      const existingLotItem = cart.find(i => i.productId === product.id && i.lotId);
      if (existingLotItem) {
        // Lote ya seleccionado — sólo incrementar
        setCart(prev => prev.map(i =>
          i.productId === product.id && i.lotId === existingLotItem.lotId
            ? { ...i, quantity: i.quantity + 1 }
            : i,
        ));
        return;
      }
      setLotSelectorProduct(product);
      setPendingLotId('');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          taxType: cartTaxType(product.taxType),
          billingEnabled: product.billingEnabled,
          quantity: 1,
          unitPrice: price,
          imageUrl: product.imageUrl,
        },
      ];
    });
  };

  const confirmLotAdd = (lot: ProductLot) => {
    if (!lotSelectorProduct) return;
    const price = resolvePrice(lotSelectorProduct, tierId, companyId, selectedBranch?.id)!;
    setCart(prev => {
      const existing = prev.find(i => i.productId === lotSelectorProduct.id);
      if (existing) {
        return prev.map(i => i.productId === lotSelectorProduct.id
          ? { ...i, quantity: i.quantity + 1, lotId: lot.id, lotNumber: lot.lotNumber, expirationDate: lot.expirationDate, lotCurrentQty: lot.currentQuantity }
          : i,
        );
      }
      return [...prev, {
        productId: lotSelectorProduct.id,
        name: lotSelectorProduct.name,
        unit: lotSelectorProduct.unit,
        taxType: cartTaxType(lotSelectorProduct.taxType),
        billingEnabled: lotSelectorProduct.billingEnabled,
        quantity: 1,
        unitPrice: price,
        imageUrl: lotSelectorProduct.imageUrl,
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        expirationDate: lot.expirationDate,
        lotCurrentQty: lot.currentQuantity,
      }];
    });
    setLotSelectorProduct(null);
    setPendingLotId('');
  };

  const updateQty = (productId: string, delta: number) => {
    if (blockedByQuote()) return;
    if (delta > 0) {
      const item = cart.find(i => i.productId === productId);
      const maxQty = item?.lotId ? (item.lotCurrentQty ?? stockByProduct[productId] ?? 0) : (stockByProduct[productId] ?? 0);
      const current = item?.quantity || 0;
      if (current + delta > maxQty) {
        toast.error(item?.lotId ? `Solo hay ${maxQty} disponible en este lote` : `Solo hay ${maxQty} en stock`);
        return;
      }
    }
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i,
        )
        .filter((i) => i.quantity > 0),
    );
  };

  const setQty = (productId: string, value: number) => {
    if (blockedByQuote()) return;
    if (isNaN(value) || value <= 0) { removeFromCart(productId); return; }
    const item = cart.find(i => i.productId === productId);
    const maxQty = item?.lotId ? (item.lotCurrentQty ?? stockByProduct[productId] ?? 0) : (stockByProduct[productId] ?? 0);
    if (value > maxQty) {
      toast.error(item?.lotId ? `Solo hay ${maxQty} disponible en este lote` : `Solo hay ${maxQty} en stock`);
      value = maxQty;
    }
    setCart((prev) => prev.map((i) => i.productId === productId ? { ...i, quantity: value } : i));
  };

  const removeFromCart = (productId: string) => {
    if (blockedByQuote()) return;
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const clearCart = () => { if (!blockedByQuote()) setCart([]); };

  const setItemTier = (productId: string, newTierId: string) => {
    if (blockedByQuote()) return;
    setCart((prev) =>
      prev.map((i) => {
        if (i.productId !== productId) return i;
        const product = products.find((p) => p.id === i.productId);
        if (!product) return i;
        const useTier = newTierId || tierId;
        const price = resolvePrice(product, useTier, companyId, selectedBranch?.id);
        if (price == null) {
          toast.error('Sin precio configurado para ese rango');
          return i;
        }
        return {
          ...i,
          unitPrice: price,
          tierOverride: newTierId && newTierId !== tierId ? newTierId : undefined,
          isCustomPrice: false,
        };
      }),
    );
  };

  const setItemCustomPrice = (productId: string, price: number) => {
    if (!canChangePrice || blockedByQuote()) return;
    setCart((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? { ...i, unitPrice: price, isCustomPrice: true, tierOverride: undefined }
          : i,
      ),
    );
  };

  const [editingPriceFor, setEditingPriceFor] = useState<string | null>(null);

  const subtotal = checkoutTotal(cart);
  const total = subtotal;
  const cartTax = taxBreakdown(cart.map(item => ({ subtotal: item.quantity * item.unitPrice, taxType: item.taxType || 'GRAVADO', taxRate: IGV_RATE })), total);
  const creditPayment = creditCheckout(total, hasInitialPayment, initialPaymentAmount, initialPaymentMethodId);
  const selectedCredit = (openCredits as CreditAccount[] | undefined)?.find(credit => credit.id === creditAccountId);
  const { base: headerBase, tax: headerTax } = checkoutResult ? taxBreakdown(checkoutResult.sale.items, checkoutResult.sale.total) : cartTax;
  const headerItemCount = checkoutResult?.sale.items.length ?? cart.length;

  const openCheckout = () => {
    if (cart.length === 0) {
      toast.error('El carrito está vacío');
      return;
    }
    if (!paymentMethodId) {
      toast.error('No hay métodos de pago configurados');
      return;
    }
    setIsCredit(false);
    setCreditAccountId('new');
    setCreditName('');
    setShowNewClient(false);
    setHasInitialPayment(false);
    setInitialPaymentAmount('');
    setInitialPaymentMethodId(paymentMethodId);
    setSplitPayments([{ paymentMethodId, amount: Math.round(total * 100) / 100 }]);
    if (voucherType !== 'NONE' && productBillingError) setVoucherType('NONE');
    setRecipient(recipientFormFromParty(selectedParty(clientId), voucherType === 'FACTURA' ? 'FACTURA' : 'BOLETA'));
    setEditRecipient(false);
    setCheckoutResult(null); setShowCheckout(true);
  };

  const splitTotal = splitPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const paymentMethodsById = useMemo(() => {
    const map = new Map<string, PaymentMethod>();
    paymentMethods.forEach((method) => map.set(method.id, method));
    return map;
  }, [paymentMethods]);

  const isCashLikeMethod = (paymentMethodId: string) => {
    const name = paymentMethodsById.get(paymentMethodId)?.name?.toLowerCase() || '';
    return /efectivo|cash|contado/.test(name);
  };

  /**
   * Single source for what the payment section, the footer summary and the confirm button show.
   * Cash is the only method that can exceed what is due (the difference is change).
   */
  const paymentState = useMemo(() => {
    const cents = (value: number) => Math.round((value || 0) * 100);
    const totalCents = cents(total);
    const valid = splitPayments.filter(payment => payment.paymentMethodId && payment.amount > 0);
    const cash = valid.filter(payment => isCashLikeMethod(payment.paymentMethodId));
    const digitalCents = valid.filter(payment => !isCashLikeMethod(payment.paymentMethodId)).reduce((sum, payment) => sum + cents(payment.amount), 0);
    const money = (value: number) => `S/ ${(value / 100).toFixed(2)}`;
    if (cash.length > 1) return { ok: false, tone: 'error' as const, text: 'Usa un solo pago en efectivo' };
    if (!valid.length) return { ok: false, tone: 'missing' as const, text: `Falta ${money(totalCents)}`, missing: totalCents / 100 };
    if (!cash.length) {
      const diff = totalCents - digitalCents;
      if (diff > 0) return { ok: false, tone: 'missing' as const, text: `Falta ${money(diff)}`, missing: diff / 100 };
      if (diff < 0) return { ok: false, tone: 'error' as const, text: `Los pagos superan el total por ${money(-diff)}` };
      return { ok: true, tone: 'complete' as const, text: 'Pago completo' };
    }
    const dueCents = totalCents - digitalCents;
    if (dueCents <= 0) return { ok: false, tone: 'error' as const, text: 'Los pagos digitales ya cubren el total. Quita el efectivo' };
    const receivedCents = cents(cash[0].amount);
    if (receivedCents < dueCents) return { ok: false, tone: 'missing' as const, text: `Falta ${money(dueCents - receivedCents)}`, missing: (dueCents - receivedCents) / 100 };
    const changeCents = receivedCents - dueCents;
    return {
      ok: true, tone: changeCents > 0 ? 'change' as const : 'complete' as const,
      text: changeCents > 0 ? `Vuelto ${money(changeCents)}` : 'Pago completo',
      received: receivedCents / 100, change: changeCents / 100,
      // A typo such as 1005 instead of 100.5 shows up as an unusually large change.
      suspicious: changeCents > Math.max(20_000, totalCents),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitPayments, total, paymentMethodsById]);

  /** After a digital amount changes, the cash row takes whatever is still due (it can be raised again to give change). */
  const rebalanceCash = (rows: { paymentMethodId: string; amount: number }[]) => {
    const cashIndex = rows.findIndex(row => isCashLikeMethod(row.paymentMethodId));
    if (cashIndex < 0) return rows;
    const digitalCents = rows.reduce((sum, row, index) => index === cashIndex || isCashLikeMethod(row.paymentMethodId) ? sum : sum + Math.round((row.amount || 0) * 100), 0);
    const due = Math.max(0, Math.round(total * 100) - digitalCents) / 100;
    return rows.map((row, index) => index === cashIndex ? { ...row, amount: due } : row);
  };
  const updatePaymentRow = (index: number, patch: Partial<{ paymentMethodId: string; amount: number }>) => {
    setSplitPayments(current => {
      const next = current.map((row, i) => i === index ? { ...row, ...patch } : row);
      const editedCash = isCashLikeMethod(next[index].paymentMethodId);
      // Typing the cash received never touches the other rows; every other change rebalances the cash row.
      return editedCash && patch.amount !== undefined && patch.paymentMethodId === undefined ? next : rebalanceCash(next);
    });
  };
  const removePaymentRow = (index: number) => setSplitPayments(current => rebalanceCash(current.filter((_, i) => i !== index)));

  const confirmSale = async () => {
    if (checkoutLock.current || showNewClient) return;
    const receiver = voucherType === 'NONE' ? undefined : recipientParty(recipient);
    if (voucherType !== 'NONE') {
      if (productBillingError) { toast.error(productBillingError); return; }
      const error = recipientFormError(recipient, total); if (error) { toast.error(error); return; }
      if (!isCredit && !fiscalReady) { toast.error(fiscalBlockReason || 'Verifica la conexión del facturador'); return; }
    }
    let payloadPayments: { paymentMethodId: string; amount: number }[] = [];
    // Only the amount due is saved; the cash handed over and the change are shown on the result screen.
    let cashReceived: number | undefined; let change: number | undefined;

    if (isCredit) {
      if (!clientId) { toast.error('Selecciona un cliente para la venta a crédito'); return; }
      if (creditAccountId === 'new' && !creditName.trim()) { toast.error('Ingresa un nombre para la cuenta de crédito'); return; }
      if (creditPayment.error) { toast.error(creditPayment.error); return; }
      payloadPayments = creditPayment.payments;
    } else {
      const validPayments = splitPayments.filter(p => p.paymentMethodId && p.amount > 0);
      if (validPayments.length === 0) { toast.error('Ingresa al menos un método de pago con monto'); return; }

      const totalCents = Math.round(total * 100);
      const cashPayments = validPayments.filter((payment) => isCashLikeMethod(payment.paymentMethodId));
      const nonCashPayments = validPayments.filter((payment) => !isCashLikeMethod(payment.paymentMethodId));
      const nonCashCents = nonCashPayments.reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);

      if (cashPayments.length > 1) {
        toast.error('Usa un solo método de pago en efectivo');
        return;
      }

      if (cashPayments.length === 0) {
        if (Math.round(splitTotal * 100) !== totalCents) {
          toast.error(`La suma de pagos (${splitTotal.toFixed(2)}) no coincide con el total (${total.toFixed(2)})`);
          return;
        }
        payloadPayments = validPayments;
      } else {
        const cashDueCents = totalCents - nonCashCents;
        const cashReceivedCents = Math.round(cashPayments[0].amount * 100);

        if (cashDueCents <= 0) {
          toast.error('Los pagos digitales ya cubren el total; elimina el pago en efectivo');
          return;
        }
        if (cashReceivedCents < cashDueCents) {
          toast.error(`Falta S/ ${((cashDueCents - cashReceivedCents) / 100).toFixed(2)} para completar la venta`);
          return;
        }

        cashReceived = cashReceivedCents / 100; change = (cashReceivedCents - cashDueCents) / 100;
        payloadPayments = validPayments.map((payment) => (
          isCashLikeMethod(payment.paymentMethodId)
            ? { ...payment, amount: cashDueCents / 100 }
            : payment
        ));
      }
    }
    checkoutLock.current = true; setCheckoutBusy(true);
    let savedSale: Sale | undefined;
    // Los hooks de mutación ya muestran su propio aviso de error; aquí no se repite.
    let mutationFailed = false;
    const markFailed = (error: unknown): never => { mutationFailed = true; throw error; };
    try {
      if (sourceQuoteId) {
        savedSale = await convertQuote.mutateAsync({
          id: sourceQuoteId,
          payload: {
            companyId,
            clientId: clientId || undefined,
            voucherType,
            isCredit,
            creditAccountId: isCredit && creditAccountId !== 'new' ? creditAccountId : undefined,
            creditName: isCredit && creditAccountId === 'new' ? creditName.trim() : undefined,
            payments: payloadPayments,
          },
        }).catch(markFailed);
      } else {
        savedSale = await createSale.mutateAsync({
          clientId: clientId || undefined,
          voucherType,
          isCredit,
          creditAccountId: isCredit && creditAccountId !== 'new' ? creditAccountId : undefined,
          creditName: isCredit && creditAccountId === 'new' ? creditName.trim() : undefined,
          items: cart.map((i) => ({
            productId: i.productId,
            companyId,
            quantity: i.quantity,
            priceTier: i.tierOverride || tierId,
            unitPrice: i.unitPrice,
            ...(i.lotId ? { lotId: i.lotId } : {}),
          })),
          payments: payloadPayments,
        } as any).catch(markFailed);
      }
      if (!savedSale?.id) throw new Error('No se recibió la referencia de la venta. Revisa Ventas antes de repetir el registro.');
      const note = voucherType === 'NONE' ? saleNoteDocument({ sale: savedSale, companies, products: allProducts, client: clients.find(client => client.id === savedSale!.clientId), branchId: selectedBranch?.id || '' }) : undefined;
      setCheckoutResult({ sale: savedSale, voucherType, receiver, documents: [], note, cashReceived, change });
      setCart([]);
      setClientId('');
      setVoucherType(rememberedVoucher(selectedBranch?.id));
      setSplitPayments([]);
      setIsCredit(false);
      setCreditAccountId('new');
      setCreditName('');
      setHasInitialPayment(false);
      setInitialPaymentAmount('');
      if (sourceQuoteId) {
        setSearchParams({});
        setSourceQuoteId('');
        setSourceQuoteNumber('');
      }
      if (voucherType !== 'NONE' && receiver) await emitCheckoutDocuments(savedSale.id, voucherType, receiver, updateResultDocuments, !isCredit, savedSale.total);
    } catch (error) {
      if (savedSale?.id) {
        const documents = await checkoutDocuments(savedSale.id).catch(() => []);
        setCheckoutResult(previous => previous ? { ...previous, documents, error: billingError(error) } : { sale: savedSale!, voucherType, receiver, documents, error: billingError(error), cashReceived, change });
      } else if (!mutationFailed) toast.error(billingError(error));
    } finally { checkoutLock.current = false; setCheckoutBusy(false); }
  };

  const creditNameMissing = isCredit && !!clientId && creditAccountId === 'new' && !creditName.trim();
  const selectedCheckoutClient = clients.find(client => client.id === clientId);
  const openAccounts = ((openCredits as CreditAccount[] | undefined) || []).filter(account => account.status !== 'PAID' && account.status !== 'CANCELLED');
  const clientDebt = clientId && openCredits ? { pending: openAccounts.reduce((sum, account) => sum + account.pendingAmount, 0), accounts: openAccounts.length } : undefined;
  // Límite de crédito del cliente (el servidor también lo valida).
  const creditLimitValue = selectedCheckoutClient?.creditLimit || 0;
  const creditLimit = isCredit && creditLimitValue > 0 && clientDebt ? (() => {
    const cents = (value: number) => Math.round(value * 100);
    const available = Math.max(0, cents(creditLimitValue) - cents(clientDebt.pending)) / 100;
    return { limit: creditLimitValue, available, exceeded: cents(clientDebt.pending) + cents(creditPayment.pending) > cents(creditLimitValue) };
  })() : undefined;
  const recipientError = voucherType !== 'NONE' ? recipientFormError(recipient, total) : undefined;
  /** What row `index` must cover once the other rows are counted. */
  const rowDue = (index: number) => Math.max(0, Math.round(total * 100) - splitPayments.reduce((sum, row, i) => i === index ? sum : sum + Math.round((row.amount || 0) * 100), 0)) / 100;
  /** Choosing the main method: digital methods are charged exact; cash keeps what was typed (or the amount due). */
  const chooseMainMethod = (methodId: string) => {
    const current = splitPayments[0];
    const cash = isCashLikeMethod(methodId);
    updatePaymentRow(0, { paymentMethodId: methodId, ...(!cash || !current?.amount ? { amount: rowDue(0) } : {}) });
  };
  const addPaymentRow = () => {
    const used = new Set(splitPayments.map(row => row.paymentMethodId));
    const next = paymentMethods.find(method => !used.has(method.id) && !isCashLikeMethod(method.id)) || paymentMethods.find(method => !used.has(method.id));
    if (!next) return;
    setSplitPayments(current => rebalanceCash([...current, { paymentMethodId: next.id, amount: isCashLikeMethod(next.id) ? 0 : Math.max(0, paymentState.missing || 0) }]));
  };
  const confirmDisabled = checkoutBusy || showNewClient || (isCredit ? (!clientId || !!creditPayment.error || creditNameMissing || !!creditLimit?.exceeded) : !paymentState.ok)
    || (voucherType !== 'NONE' && (!!productBillingError || !!recipientFormError(recipient, total) || (!isCredit && !fiscalReady)));
  const checkoutRef = useRef<HTMLDivElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const newSaleRef = useRef<HTMLButtonElement>(null);
  useDialogBehavior(showCheckout, checkoutRef, { onEscape: () => { if (showNewClient) setShowNewClient(false); else closeCheckout(); }, focusFirstField: false });
  // Opening: the cursor waits in the cash received field (not on touch screens, where it would pop the keyboard).
  // Finished: "Nueva venta" gets the focus, so Enter starts the next sale.
  useEffect(() => {
    if (!showCheckout) return;
    const timer = setTimeout(() => {
      if (checkoutResult) { newSaleRef.current?.focus(); return; }
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      if (!coarse) { cashInputRef.current?.focus(); cashInputRef.current?.select(); }
    }, 30);
    return () => clearTimeout(timer);
  }, [showCheckout, !!checkoutResult]);
  /** Enter in a payment field confirms the sale; lookup forms keep Enter for themselves. */
  const checkoutKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' || event.defaultPrevented || checkoutResult || confirmDisabled) return;
    const target = event.target as HTMLElement;
    if (target.tagName !== 'INPUT' || target.closest('[data-no-enter-submit]')) return;
    event.preventDefault();
    void confirmSale();
  };
  const ticketDocument = checkoutResult ? checkoutResult.documents.find(document => ['ACCEPTED', 'PENDING'].includes(document.status)) || checkoutResult.note : undefined;
  const printTicket = async () => {
    if (!ticketDocument) return;
    const target = window.open('', '_blank');
    if (!target) { toast.error('Permite abrir la ventana de impresión o usa "Ver A4 y ticket".'); return; }
    target.opener = null; target.document.title = 'Ticket'; target.document.body.textContent = 'Preparando el ticket para imprimir…';
    try { const pdf = await import('../../billing/utils/documentPdf'); await pdf.printBillingDocument(ticketDocument, 'TICKET', {}, target); }
    catch { target.close(); toast.error('No se pudo preparar el ticket. Intenta nuevamente.'); }
  };

  return (
    <div className="-mx-4 -mt-4 -mb-24 lg:-m-8 h-[calc(100vh-8rem)] lg:h-[calc(100vh-4rem)] flex bg-surface">
      {/* Products panel */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <div className="bg-white border-b border-gray-200 px-4 lg:px-6 py-2 lg:py-3 flex flex-col gap-2">
          {/* Fila 1: nombre + empresa/contador/toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nombre del producto…"
                className="w-full pl-9 pr-8 py-2 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white transition-colors"
              />
              {search && (
                <button onClick={() => { setSearch(''); searchRef.current?.focus(); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X size={14} />
                </button>
              )}
            </div>
            {/* Contador + toggle + empresa */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button type="button" aria-label="Actualizar productos y stock" title="Actualizar productos y stock sin vaciar el carrito" disabled={stockFetching || productsFetching} onClick={() => { void refetchProducts(); void refetchStock(); }} className="rounded-lg border border-gray-200 bg-white p-2 text-primary-700 hover:bg-primary-50 disabled:opacity-50"><RefreshCw size={16} className={stockFetching || productsFetching ? 'animate-spin' : ''} /></button>
              {productsFetching && isSearching && (
                <span className="hidden sm:flex text-xs text-gray-400 whitespace-nowrap items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full border-2 border-gray-300 border-t-primary-500 animate-spin inline-block" />
                </span>
              )}
              {!productsFetching && isSearching && (
                <span className="hidden sm:inline text-xs text-gray-500 whitespace-nowrap bg-gray-100 px-2 py-1 rounded-lg font-medium">
                  {filteredProducts.length}
                </span>
              )}
              <div className="flex items-center bg-gray-100 rounded-xl p-0.5 flex-shrink-0">
                <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-white shadow-sm text-primary-600' : 'text-gray-400 hover:text-gray-600'}`} title="Vista tarjetas"><LayoutGrid size={15} /></button>
                <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-white shadow-sm text-primary-600' : 'text-gray-400 hover:text-gray-600'}`} title="Vista lista"><List size={15} /></button>
              </div>
              <button type="button" onClick={() => setShowFilters(value => !value)} aria-expanded={showFilters} aria-label="Filtros por ingrediente activo y control" className={`sm:hidden relative rounded-lg border p-2 ${showFilters ? 'border-primary-300 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white text-gray-500'}`}>
                <SlidersHorizontal size={16} />
                {(ingredientFilter || controlFilter) && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-primary-600" />}
              </button>
            </div>
          </div>

          {/* Fila 2: ingrediente activo + control (en móvil, tras el botón Filtros) */}
          <div className={`${showFilters || ingredientFilter || controlFilter ? 'flex' : 'hidden'} sm:flex items-center gap-2`}>
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input value={ingredientFilter} onChange={(e) => setIngredientFilter(e.target.value)}
                placeholder="Ingrediente activo…"
                className="w-full pl-8 pr-7 py-1.5 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white transition-colors" />
              {ingredientFilter && (
                <button onClick={() => setIngredientFilter('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><X size={13} /></button>
              )}
            </div>
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input value={controlFilter} onChange={(e) => setControlFilter(e.target.value)}
                placeholder="Control…"
                className="w-full pl-8 pr-7 py-1.5 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white transition-colors" />
              {controlFilter && (
                <button onClick={() => setControlFilter('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><X size={13} /></button>
              )}
            </div>
          </div>
        </div>

        {/* Category tabs — fila 1: categorías padre */}
        <div ref={catRowRef} className="bg-white border-b border-gray-200 px-4 lg:px-6 py-2 flex gap-2 overflow-x-auto scrollbar-thin">
          <button
            onClick={() => { setSelectedParentId(''); setCategoryId(''); }}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
              !categoryId && !selectedParentId ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            Todos
          </button>
          {topLevel.map((c) => {
            const hasSubs = !!(subsByParent[c.id]?.length);
            const isActive = selectedParentId === c.id
              || categoryId === c.id
              || !!(subsByParent[c.id]?.some(s => s.id === categoryId));
            return (
              <button
                key={c.id}
                onClick={() => {
                  if (hasSubs) {
                    setSelectedParentId(prev => prev === c.id ? '' : c.id);
                    setCategoryId('');
                  } else {
                    setSelectedParentId('');
                    setCategoryId(prev => prev === c.id ? '' : c.id);
                  }
                }}
                className={`inline-flex items-center gap-1 px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
                  isActive ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {c.name}
                {hasSubs && (
                  <ChevronDown
                    size={12}
                    className={`transition-transform duration-200 ${selectedParentId === c.id ? 'rotate-180' : ''}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Category tabs — fila 2: subcategorías (aparece al seleccionar un padre con hijos) */}
        {selectedParentId && (subsByParent[selectedParentId]?.length ?? 0) > 0 && (
          <div ref={subRowRef} className="bg-gray-50 border-b border-gray-200 px-4 lg:px-6 py-2 flex items-center gap-2 overflow-x-auto scrollbar-thin">
            <span className="text-[11px] text-gray-400 font-semibold uppercase tracking-wide whitespace-nowrap flex-shrink-0">
              {topLevel.find(c => c.id === selectedParentId)?.name}
            </span>
            <span className="text-gray-300 flex-shrink-0 select-none">›</span>
            <button
              onClick={() => setCategoryId('')}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
                !categoryId ? 'bg-primary-600 text-white' : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-100'
              }`}
            >
              Todas
            </button>
            {subsByParent[selectedParentId].map(sub => (
              <button
                key={sub.id}
                onClick={() => setCategoryId(prev => prev === sub.id ? '' : sub.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
                  categoryId === sub.id
                    ? 'bg-primary-600 text-white'
                    : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                {sub.name}
              </button>
            ))}
          </div>
        )}

        {/* Products grid */}
        <div className="flex-1 overflow-auto p-3 pb-20 lg:p-6 relative">
          {productsFetching && filteredProducts.length > 0 && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10 pointer-events-none">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary-500" />
            </div>
          )}
          {productsFetching && filteredProducts.length === 0 ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <Package size={48} className="mb-3" />
              <div className="text-sm">
                {isSearching ? 'Sin resultados para tu búsqueda' : 'Sin productos en esta categoría'}
              </div>
            </div>
          ) : (
            <>
            {/* ── LIST VIEW ── */}
            {viewMode === 'list' && (
              <div className="space-y-1.5">
                {filteredProducts.map((p) => {
                  const price = tierId && companyId ? resolvePrice(p, tierId, companyId, selectedBranch?.id) : undefined;
                  const qty = cartQty(p.id);
                  const stock = stockByProduct[p.id] ?? 0;
                  const available = stock - qty;
                  const isOutOfStock = !stockLoading && stock === 0;
                  const ings = p.activeIngredients?.length
                    ? p.activeIngredients
                    : p.activeIngredient ? [{ name: p.activeIngredient, concentration: '' }] : [];
                  const hasInfo = ings.length > 0 || !!p.control || !!p.dosis || !!p.location;
                  const showingInfo = infoProductId === p.id;
                  return (
                    <div key={p.id} className={`bg-white rounded-xl shadow-card overflow-hidden ${isOutOfStock ? 'opacity-60' : ''}`}>
                      <div className="flex items-center gap-2.5 px-3 py-2.5">
                        {/* Thumbnail con badge de cantidad en carrito */}
                        <div className="relative w-10 h-10 flex-shrink-0">
                          <div className="w-10 h-10 rounded-lg bg-primary-50 flex items-center justify-center overflow-hidden">
                            {p.imageUrl
                              ? <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                              : <Package size={18} className="text-primary-400" />
                            }
                          </div>
                          {qty > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 bg-primary-600 text-white text-[10px] font-bold rounded-full w-4.5 h-4.5 min-w-[18px] min-h-[18px] flex items-center justify-center leading-none px-0.5">
                              {qty}
                            </span>
                          )}
                        </div>
                        {/* Nombre + stock + precio */}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-800 truncate leading-snug">{p.name}</div>
                          {p.billingEnabled === false && <span className="text-[11px] font-medium text-amber-800">Solo nota de venta</span>}
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${isOutOfStock ? 'bg-red-50 text-red-600' : stock <= 10 ? 'bg-yellow-50 text-yellow-700' : 'bg-gray-100 text-gray-500'}`}>
                              {stockLoading ? 'Consultando stock...' : isOutOfStock ? 'Agotado' : `Stock: ${stock}`}
                            </span>
                            {price != null && (
                              <span className="text-sm font-bold text-gray-900">S/ {price.toFixed(2)}</span>
                            )}
                          </div>
                        </div>
                        {/* Info + Add/remove */}
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {hasInfo && (
                            <button
                              onClick={() => setInfoProductId(showingInfo ? null : p.id)}
                              className={`w-10 h-10 lg:w-7 lg:h-7 rounded-full text-[11px] font-bold flex items-center justify-center transition-colors ${showingInfo ? 'bg-yellow-500 text-white' : 'bg-yellow-400 text-yellow-900 hover:bg-yellow-500'}`}
                              title="Ver datos del producto"
                            >
                              ?
                            </button>
                          )}
                          {qty > 0 && (
                            <button
                              onClick={() => updateQty(p.id, -1)}
                              aria-label={`Quitar una unidad de ${p.name}`}
                              className="w-10 h-10 lg:w-7 lg:h-7 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
                            >
                              <Minus size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (available <= 0) { toast.error(`Sin stock disponible para ${p.name}`); return; }
                              addToCart(p);
                            }}
                            disabled={isOutOfStock}
                            aria-label={`Agregar ${p.name}`}
                            className="w-10 h-10 lg:w-7 lg:h-7 rounded-lg bg-primary-600 text-white flex items-center justify-center hover:bg-primary-700 disabled:opacity-40 transition-colors"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>
                      {/* Info expandible */}
                      {showingInfo && (
                        <div className="px-3 pb-3 pt-1 border-t border-gray-100 bg-yellow-50 space-y-1.5 text-xs text-gray-700">
                          {ings.length > 0 && (
                            <div><span className="font-semibold text-gray-500 uppercase tracking-wide text-[10px]">Ingredientes activos: </span>
                              {ings.map((ing, i) => <span key={i}>{ing.name}{ing.concentration ? ` (${ing.concentration})` : ''}{i < ings.length - 1 ? ', ' : ''}</span>)}
                            </div>
                          )}
                          {p.control && <div><span className="font-semibold text-gray-500 uppercase tracking-wide text-[10px]">Control: </span>{p.control}</div>}
                          {p.dosis && <div><span className="font-semibold text-gray-500 uppercase tracking-wide text-[10px]">Dosis: </span>{p.dosis}</div>}
                          {p.location && <div><span className="font-semibold text-gray-500 uppercase tracking-wide text-[10px]">Ubicación: </span>{p.location}</div>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {/* ── GRID VIEW ── */}
            {viewMode === 'grid' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-4">
              {filteredProducts.map((p) => {
                const price = tierId && companyId ? resolvePrice(p, tierId, companyId, selectedBranch?.id) : undefined;
                const qty = cartQty(p.id);
                const stock = stockByProduct[p.id] ?? 0;
                const available = stock - qty;
                const stockColor =
                  stock === 0
                    ? 'bg-red-50 text-red-600'
                    : stock <= 10
                    ? 'bg-yellow-50 text-yellow-700'
                    : 'bg-gray-50 text-gray-600';
                const ings = p.activeIngredients?.length
                  ? p.activeIngredients
                  : p.activeIngredient
                  ? [{ name: p.activeIngredient, concentration: '' }]
                  : [];
                  const isOutOfStock = !stockLoading && stock === 0;
                const showingInfo = infoProductId === p.id;
                const hasInfo = ings.length > 0 || !!p.control || !!p.dosis || !!p.location;

                const activateCard = () => {
                  if (showingInfo) { setInfoProductId(null); return; }
                  if (available <= 0) {
                    toast.error(`Sin stock disponible para ${p.name}`);
                    return;
                  }
                  addToCart(p);
                };
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Agregar ${p.name}`}
                    onClick={activateCard}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activateCard(); }
                    }}
                    className={`relative cursor-pointer bg-white rounded-xl shadow-card p-3 sm:p-4 text-left hover:shadow-card-hover hover:-translate-y-0.5 transition-all group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${isOutOfStock ? 'opacity-70' : ''}`}
                  >
                    {qty > 0 && !showingInfo && (
                      <span className="absolute top-2 left-2 z-10 bg-primary-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
                        {qty}
                      </span>
                    )}
                    <span className={`absolute top-2 right-2 z-10 text-xs font-semibold px-2 py-1 rounded-md shadow-sm ${stockColor}`}>
                      {isOutOfStock ? 'Agotado' : `Stock: ${stock}`}
                    </span>

                    {/* Info overlay */}
                    {showingInfo && (
                      <div
                        onClick={e => e.stopPropagation()}
                        className="absolute inset-0 z-20 bg-white rounded-xl p-3 flex flex-col shadow-card"
                      >
                        <div className="flex-1 overflow-y-auto space-y-2.5 min-h-0">
                          {ings.length > 0 && (
                            <div>
                              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Ingredientes activos</div>
                              <div className="space-y-1">
                                {ings.map((ing, i) => (
                                  <div key={i} className="text-xs">
                                    <span className="font-semibold text-gray-800">{ing.name}</span>
                                    {ing.concentration && (
                                      <span className="ml-1 text-gray-500 font-mono">{ing.concentration}</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {p.control && (
                            <div>
                              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Control</div>
                              <span className="text-xs text-gray-800">{p.control}</span>
                            </div>
                          )}
                          {p.dosis && (
                            <div>
                              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Dosis</div>
                              <span className="text-xs text-gray-800">{p.dosis}</span>
                            </div>
                          )}
                          {p.location && (
                            <div>
                              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Ubicación</div>
                              <span className="text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">{p.location}</span>
                            </div>
                          )}
                          {!hasInfo && (
                            <p className="text-xs text-gray-400 italic">Sin información adicional.</p>
                          )}
                        </div>
                        <button
                          onClick={e => { e.stopPropagation(); setInfoProductId(null); }}
                          className="mt-2 w-full py-1.5 bg-yellow-400 hover:bg-yellow-500 text-yellow-900 text-xs font-bold rounded-lg transition-colors"
                        >
                          Cerrar
                        </button>
                      </div>
                    )}

                    <div className="relative w-full aspect-[4/3] rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center mb-3 group-hover:bg-primary-100 transition-colors overflow-hidden">
                      {p.imageUrl
                        ? <img src={p.imageUrl} alt={p.name} className="absolute inset-0 w-full h-full object-cover" />
                        : <Package size={32} />
                      }
                      {/* Info button — shown when there are ingredients or location */}
                      {hasInfo && (
                        <button
                          onClick={e => { e.stopPropagation(); setInfoProductId(showingInfo ? null : p.id); }}
                          aria-label={`Ver datos de ${p.name}`}
                          className={`absolute bottom-1 right-1 w-9 h-9 lg:bottom-1.5 lg:right-1.5 lg:w-6 lg:h-6 rounded-full text-[11px] font-bold flex items-center justify-center transition-colors shadow-sm ${showingInfo ? 'bg-yellow-500 text-white' : 'bg-yellow-400 text-yellow-900 hover:bg-yellow-500'}`}
                          title="Ver ingredientes activos"
                        >
                          ?
                        </button>
                      )}
                    </div>
                    <div className="text-sm font-medium text-gray-800 leading-tight line-clamp-2 min-h-[2.5rem]">
                      {p.name}
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-base font-bold text-gray-900">
                        {price != null ? `S/ ${price.toFixed(2)}` : '—'}
                      </span>
                      <span className="w-7 h-7 rounded-lg bg-primary-600 text-white flex items-center justify-center shadow-sm group-hover:bg-primary-700">
                        <Plus size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
            {!isSearching && totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-6 pb-2">
                <button
                  onClick={() => setBrowsePage(p => Math.max(1, p - 1))}
                  disabled={browsePage === 1 || productsFetching}
                  className="px-4 py-1.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  ← Anterior
                </button>
                <span className="text-sm text-gray-500 font-medium tabular-nums whitespace-nowrap">
                  {browsePage} / {totalPages}
                  <span className="text-gray-400 font-normal ml-1.5">({totalProducts} productos)</span>
                </span>
                <button
                  onClick={() => setBrowsePage(p => Math.min(totalPages, p + 1))}
                  disabled={browsePage === totalPages || productsFetching}
                  className="px-4 py-1.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Siguiente →
                </button>
              </div>
            )}
            </>
          )}
        </div>
      </div>

      {/* Cart panel — fixed drawer on mobile, static panel on desktop */}
      <aside className={`fixed top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] right-0 z-40 w-[85vw] max-w-sm bg-white border-l border-gray-200 flex flex-col transform transition-transform duration-300 ease-in-out lg:static lg:top-auto lg:bottom-auto lg:w-96 xl:w-[440px] 2xl:w-[500px] lg:max-w-none lg:z-auto lg:translate-x-0 ${cartOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="px-5 py-4 border-b border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart size={20} className="text-primary-600" />
              <div>
                <div className="text-base font-semibold text-gray-800">Carrito</div>
                <div className="text-sm text-gray-500">
                  {cart.length} {cart.length === 1 ? 'producto' : 'productos'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {cart.length > 0 && !quoteLocked && (
                <button
                  onClick={clearCart}
                  className="text-sm text-gray-500 hover:text-red-500 transition-colors px-3 py-2.5 lg:p-0 rounded-lg"
                >
                  Limpiar
                </button>
              )}
              <button
                onClick={() => setCartOpen(false)}
                aria-label="Cerrar carrito"
                className="lg:hidden text-gray-400 hover:text-gray-600 p-2.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          </div>
          {quoteLocked && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-start gap-2">
                <Lock size={16} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Cotización {sourceQuoteNumber} cargada</p>
                  <p className="text-xs mt-0.5">Se venderá tal como se cotizó: productos, cantidades y precios están bloqueados.</p>
                </div>
              </div>
              <button type="button" onClick={unlinkQuote} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">
                <Unlink size={14} /> Desvincular y editar como venta normal
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 mb-2">
            <Building2 size={16} className="text-gray-400" />
            <span className="text-sm text-gray-500 shrink-0 w-16">Empresa:</span>
            <PickerSelect label="Empresa" value={companyId} onChange={setCompanyId} className="flex-1"
              options={companies.map((c) => ({ value: c.id, label: c.name, hint: c.ruc ? `RUC ${c.ruc}` : undefined }))}
              disabled={quoteLocked}
              title={quoteLocked ? 'La empresa viene de la cotización' : undefined} />
          </div>
          <div className="flex items-center gap-2">
            <Tag size={16} className="text-gray-400" />
            <span className="text-sm text-gray-500 shrink-0 w-16">Rango:</span>
            <PickerSelect label="Rango de precio" value={tierId} onChange={setTierId} className="flex-1"
              options={tiers.map((t) => ({ value: t.id, label: t.name }))} />
          </div>
        </div>

        <div className="flex-1 overflow-auto px-3 py-3 space-y-2">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 py-12">
              <ShoppingCart size={40} className="mb-2 opacity-50" />
              <div className="text-sm">Agrega productos al carrito</div>
            </div>
          ) : (
            cart.map((item) => {
              const effectiveTierId = item.tierOverride || tierId;
              const effectiveTierName = item.isCustomPrice
                ? 'Personalizado'
                : tiers.find((t) => t.id === effectiveTierId)?.name || '';
              const isOverridden = !!item.tierOverride || !!item.isCustomPrice;
              const isEditing = editingPriceFor === item.productId;
              const lotExpired = item.expirationDate ? new Date(item.expirationDate) < new Date() : false;
              return (
                <div key={item.productId} className={`rounded-xl p-3 ${lotExpired ? 'bg-red-50' : 'bg-gray-50'}`}>
                  {/* Fila 1: ícono + nombre + papelera */}
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-white text-primary-600 flex items-center justify-center shrink-0 overflow-hidden">
                      {item.imageUrl
                        ? <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                        : <Package size={15} />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-gray-800 truncate leading-snug">{item.name}</div>
                      {item.lotNumber && (
                        <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${lotExpired ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                            Lote: {item.lotNumber}
                          </span>
                          {item.expirationDate && (
                            <span className={`text-[10px] font-medium ${lotExpired ? 'text-red-500' : 'text-gray-400'}`}>
                              {lotExpired
                                ? `VENCIDO ${new Date(item.expirationDate).toLocaleDateString('es-PE', { timeZone: 'UTC' })}`
                                : `Vence ${new Date(item.expirationDate).toLocaleDateString('es-PE', { timeZone: 'UTC' })}`
                              }
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {!quoteLocked && (
                      <button
                        onClick={() => removeFromCart(item.productId)}
                        aria-label={`Quitar ${item.name} del carrito`}
                        className="text-gray-400 hover:text-red-500 transition-colors flex-shrink-0 p-3 -m-2 lg:p-1 lg:m-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  {/* Fila 2: precio · unidad · tier | controles cantidad */}
                  <div className="flex items-center justify-between gap-2 mt-2 pl-10">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-sm font-medium text-gray-700">
                        S/ {item.unitPrice.toFixed(2)}
                      </span>
                      <span className="text-xs text-gray-400">· {item.unit}</span>
                      <button
                        onClick={() => setEditingPriceFor(isEditing ? null : item.productId)}
                        disabled={quoteLocked}
                        className={`text-[11px] px-2 py-2 lg:px-1.5 lg:py-0.5 disabled:cursor-default disabled:hover:bg-transparent rounded-md font-medium transition-colors flex items-center gap-0.5 ${
                          isOverridden
                            ? 'bg-primary-100 text-primary-700 hover:bg-primary-200'
                            : 'text-gray-400 hover:text-primary-600 hover:bg-gray-100'
                        }`}
                        title={canChangePrice ? 'Cambiar precio / rango' : 'Seleccionar rango configurado'}
                      >
                        <Pencil size={9} /> {effectiveTierName}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => updateQty(item.productId, -1)}
                        disabled={quoteLocked}
                        aria-label={`Quitar una unidad de ${item.name}`}
                        className="w-10 h-10 lg:w-7 lg:h-7 rounded-md bg-white border border-gray-200 text-gray-500 hover:bg-gray-100 flex items-center justify-center disabled:opacity-40"
                      >
                        <Minus size={12} />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => setQty(item.productId, parseFloat(e.target.value))}
                        onFocus={(e) => e.target.select()}
                        disabled={quoteLocked}
                        aria-label={`Cantidad de ${item.name}`}
                        className="text-sm font-semibold w-12 h-10 lg:w-10 lg:h-7 text-center disabled:bg-gray-100 border border-gray-200 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-primary-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        onClick={() => updateQty(item.productId, 1)}
                        disabled={quoteLocked}
                        aria-label={`Agregar una unidad de ${item.name}`}
                        className="w-10 h-10 lg:w-7 lg:h-7 rounded-md bg-primary-600 text-white hover:bg-primary-700 flex items-center justify-center disabled:opacity-40"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                  {isEditing && !quoteLocked && (
                    <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                      <div className="text-[11px] text-gray-500 font-medium">Cambiar rango de precio</div>
                      <div className="flex flex-wrap gap-1">
                        {tiers.map((t) => {
                          const isActive = !item.isCustomPrice && effectiveTierId === t.id;
                          return (
                            <button
                              key={t.id}
                              onClick={() => {
                                setItemTier(item.productId, t.id);
                                setEditingPriceFor(null);
                              }}
                              className={`text-xs px-2 py-1 rounded-md font-medium transition-colors ${
                                isActive
                                  ? 'bg-primary-600 text-white'
                                  : 'bg-white border border-gray-200 text-gray-600 hover:border-primary-400'
                              }`}
                            >
                              {t.name}
                            </button>
                          );
                        })}
                      </div>
                      {canChangePrice && <>
                      <div className="text-[11px] text-gray-500 font-medium pt-1">Precio personalizado</div>
                      <div className="flex gap-1.5">
                        <div className="relative flex-1">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">S/</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            defaultValue={item.unitPrice.toFixed(2)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                const v = parseFloat((e.target as HTMLInputElement).value);
                                if (!isNaN(v) && v >= 0) {
                                  setItemCustomPrice(item.productId, v);
                                  setEditingPriceFor(null);
                                }
                              }
                            }}
                            className="w-full pl-7 pr-2 py-1 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                          />
                        </div>
                        <button
                          onClick={(e) => {
                            const input = (e.currentTarget.previousElementSibling as HTMLElement)
                              ?.querySelector('input') as HTMLInputElement;
                            const v = parseFloat(input?.value || '0');
                            if (!isNaN(v) && v >= 0) {
                              setItemCustomPrice(item.productId, v);
                              setEditingPriceFor(null);
                            }
                          }}
                          className="px-3 py-1 bg-primary-600 text-white text-xs font-medium rounded-md hover:bg-primary-700"
                        >
                          Aplicar
                        </button>
                      </div>
                      </>}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-4 space-y-2">
            <div className="flex justify-between text-base text-gray-600">
              <span>Subtotal</span>
              <span className="font-medium">S/ {cartTax.base.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base text-gray-600">
              <span>IGV (18%)</span>
              <span className="font-medium">S/ {cartTax.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-baseline pt-2 border-t border-gray-100">
              <span className="text-base font-semibold text-gray-700">Total</span>
              <span className="text-2xl font-bold text-primary-600">S/ {total.toFixed(2)}</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  if (cart.length === 0) { toast.error('El carrito está vacío'); return; }
                  setShowQuoteModal(true);
                }}
                disabled={quoteLocked}
                className="flex-1 mt-2 disabled:opacity-40 disabled:cursor-not-allowed py-3 bg-white border border-primary-600 text-primary-700 rounded-xl hover:bg-primary-50 font-semibold transition-colors flex items-center justify-center gap-2"
                title="Guardar como cotización"
              >
                <ScrollText size={18} />
                Cotización
              </button>
              <button
                onClick={openCheckout}
                className="flex-1 mt-2 py-3 bg-primary-600 text-white rounded-xl hover:bg-primary-700 font-semibold transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <CreditCard size={18} />
                Cobrar
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Checkout modal */}
      {showQuoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowQuoteModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-card-hover w-full max-w-md mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2"><ScrollText size={18} /> Nueva Cotización</h2>
              <button onClick={() => setShowQuoteModal(false)} className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Cliente</label>
                <SelectField
                  value={quoteClientId}
                  onChange={(e) => {
                    setQuoteClientId(e.target.value);
                    const c = clients.find(cl => cl.id === e.target.value);
                    setQuoteClientName(c?.name || '');
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="">— Cliente ocasional —</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </SelectField>
              </div>
              {!quoteClientId && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Nombre del cliente <span className="text-gray-400 font-normal">(opcional)</span></label>
                  <input value={quoteClientName} onChange={(e) => setQuoteClientName(e.target.value)} placeholder="Cliente ocasional" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Válida hasta</label>
                <input type="date" min={localDay(0)} value={quoteValidUntil} onChange={(e) => setQuoteValidUntil(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Observaciones <span className="text-gray-400 font-normal">(opcional)</span></label>
                <textarea value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} rows={2} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
              </div>
              <div className="bg-primary-50 rounded-xl p-4 flex items-center justify-between">
                <span className="text-sm text-gray-600">Total cotización</span>
                <span className="text-2xl font-bold text-primary-700">S/ {total.toFixed(2)}</span>
              </div>
              <button
                onClick={async () => {
                  try {
                    await createQuote.mutateAsync({
                      companyId,
                      clientId: quoteClientId || undefined,
                      clientName: quoteClientName || undefined,
                      validUntil: quoteValidUntil,
                      notes: quoteNotes || undefined,
                      items: cart.map(i => ({
                        productId: i.productId,
                        companyId,
                        quantity: i.quantity,
                        priceTier: i.tierOverride || tierId,
                        unitPrice: i.unitPrice,
                      })),
                    });
                    setShowQuoteModal(false);
                    setCart([]);
                    setQuoteClientId('');
                    setQuoteClientName('');
                    setQuoteNotes('');
                  } catch { /* toast handled by hook */ }
                }}
                disabled={createQuote.isPending}
                className="w-full py-3 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 font-semibold transition-colors shadow-sm"
              >
                {createQuote.isPending ? 'Guardando…' : 'Guardar cotización'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lot selector modal */}
      {lotSelectorProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { setLotSelectorProduct(null); setPendingLotId(''); }} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Seleccionar lote</h2>
                <p className="text-sm text-gray-500 truncate">{lotSelectorProduct.name}</p>
              </div>
              <button onClick={() => { setLotSelectorProduct(null); setPendingLotId(''); }} className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {lotsLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary-600" />
                </div>
              ) : productLots.length === 0 ? (
                <div className="text-center py-10 text-gray-400">
                  <Package size={32} className="mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No hay lotes con stock disponible</p>
                </div>
              ) : (
                productLots.map(lot => {
                  const expired = lot.expirationDate ? new Date(lot.expirationDate) < new Date() : false;
                  const expiringSoon = !expired && lot.expirationDate
                    ? (new Date(lot.expirationDate).getTime() - Date.now()) < 30 * 24 * 60 * 60 * 1000
                    : false;
                  const isSelected = pendingLotId === lot.id;
                  return (
                    <button
                      key={lot.id}
                      onClick={() => setPendingLotId(isSelected ? '' : lot.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-colors text-left ${
                        isSelected
                          ? expired ? 'border-red-400 bg-red-50' : 'border-primary-500 bg-primary-50'
                          : expired
                            ? 'border-red-200 bg-red-50/40 hover:border-red-300'
                            : expiringSoon
                              ? 'border-yellow-200 bg-yellow-50/40 hover:border-yellow-300'
                              : 'border-gray-200 bg-white hover:border-primary-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-gray-800 text-sm">{lot.lotNumber}</div>
                        {lot.expirationDate ? (
                          <div className={`text-xs mt-0.5 font-medium ${expired ? 'text-red-600' : expiringSoon ? 'text-yellow-700' : 'text-gray-500'}`}>
                            {expired ? 'VENCIDO — ' : expiringSoon ? 'Por vencer — ' : 'Vence '}
                            {new Date(lot.expirationDate).toLocaleDateString('es-PE', { timeZone: 'UTC' })}
                          </div>
                        ) : (
                          <div className="text-xs text-gray-400 mt-0.5">Sin fecha de vencimiento</div>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0 ml-4">
                        <div className={`text-base font-bold ${expired ? 'text-red-600' : 'text-gray-800'}`}>{lot.currentQuantity}</div>
                        <div className="text-[10px] text-gray-400 uppercase tracking-wide">disponible</div>
                      </div>
                    </button>
                  );
                })
              )}

              {pendingLot && pendingLotExpired && (
                <div className="mt-2 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                  <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-red-700">Lote vencido</p>
                    <p className="text-xs text-red-600 mt-0.5">
                      Este lote venció el{' '}
                      {new Date(pendingLot.expirationDate!).toLocaleDateString('es-PE', { timeZone: 'UTC' })}.
                      Solo continúa si el cliente acepta producto vencido.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 pb-4 pt-3 border-t border-gray-100 flex gap-2 shrink-0">
              <button
                onClick={() => { setLotSelectorProduct(null); setPendingLotId(''); }}
                className="flex-1 py-2.5 bg-gray-100 text-gray-600 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
              {pendingLot && (
                <button
                  onClick={() => confirmLotAdd(pendingLot)}
                  className={`flex-1 py-2.5 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm ${
                    pendingLotExpired ? 'bg-red-500 hover:bg-red-600' : 'bg-primary-600 hover:bg-primary-700'
                  }`}
                >
                  {pendingLotExpired ? 'Agregar (vencido)' : 'Agregar al carrito'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4">
          {/* While charging, a stray click outside must not discard what was typed. */}
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={checkoutResult ? startNewSale : undefined} />
          <div ref={checkoutRef} tabIndex={-1} onKeyDown={checkoutKeyDown} role="dialog" aria-modal="true" aria-label="Cobrar venta"
            className={`relative bg-white sm:rounded-2xl shadow-2xl w-full flex flex-col h-full sm:h-auto sm:max-h-[94vh] focus:outline-none ${checkoutResult ? 'sm:max-w-xl' : 'sm:max-w-2xl lg:max-w-5xl'}`}>

            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pt-4">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-gray-900">{checkoutResult ? 'Venta registrada' : 'Cobrar venta'}</h2>
                <p className="truncate text-xs text-gray-500">{headerItemCount} {headerItemCount === 1 ? 'producto' : 'productos'}{selectedBranch?.name ? ` · ${selectedBranch.name}` : ''}{sourceQuoteNumber && !checkoutResult ? ` · Cotización ${sourceQuoteNumber}` : ''}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`text-xl font-extrabold tracking-tight ${checkoutResult ? '' : 'lg:hidden'} ${isCredit && !checkoutResult ? 'text-orange-600' : 'text-gray-900'}`}>S/ {(checkoutResult?.sale.total ?? total).toFixed(2)}</span>
                <button disabled={checkoutBusy} onClick={checkoutResult ? startNewSale : closeCheckout} aria-label="Cerrar cobro" className="rounded-xl p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800">
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className={`flex-1 overflow-y-auto ${checkoutResult ? 'px-4 py-4 sm:px-6 sm:py-6' : ''}`}>
              {checkoutResult ? <CheckoutBillingResult sale={checkoutResult.sale} documents={checkoutResult.documents} error={checkoutResult.error} note={checkoutResult.note} busy={checkoutBusy} onPreview={setPrintPreview} onRefresh={refreshEmission} cashReceived={checkoutResult.cashReceived} change={checkoutResult.change} />
              : <fieldset disabled={checkoutBusy} className="min-w-0">
              <div className="grid lg:grid-cols-[1.08fr_1fr]">

              {/* A · Comprobante y cliente (derecha en escritorio, primero en celular) */}
              <section aria-label="Comprobante y cliente" className="space-y-4 px-4 pt-4 sm:px-6 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-gray-100 lg:bg-gray-50 lg:pt-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Comprobante</span>
                    <span className="text-xs font-semibold text-primary-700">Recordado en esta sucursal</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1" role="radiogroup" aria-label="Tipo de comprobante">
                    {(['NONE', 'BOLETA', 'FACTURA'] as const).map((v) => (
                      <button key={v} type="button" role="radio" aria-checked={voucherType === v} onClick={() => chooseVoucher(v)}
                        disabled={checkoutBusy || (v !== 'NONE' && !!productBillingError)} title={v !== 'NONE' ? productBillingError : undefined}
                        className={`rounded-lg py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${voucherType === v ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
                        {v === 'NONE' ? 'Nota de venta' : v === 'BOLETA' ? 'Boleta' : 'Factura'}
                      </button>
                    ))}
                  </div>
                  {productBillingError && <p role="alert" className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">{productBillingError} Puedes vender con nota de venta o guardar una cotización.</p>}
                </div>

                <CheckoutClientPicker selected={selectedCheckoutClient} disabled={checkoutBusy}
                  onSelect={client => { if (client) setCheckoutClients(previous => [...previous.filter(item => item.id !== client.id), client]); selectCheckoutClient(client); }}
                  onManual={() => setShowNewClient(true)} debt={clientDebt} requireRuc={voucherType === 'FACTURA'}
                  requirement={isCredit ? 'Obligatorio para crédito' : voucherType === 'FACTURA' ? 'RUC obligatorio' : voucherType === 'BOLETA' && Math.round(total * 100) > 70_000 ? 'DNI o RUC obligatorio (más de S/ 700)' : 'Opcional'} />
                {showNewClient && <div data-no-enter-submit><CheckoutClientForm onCancel={() => setShowNewClient(false)} onSelect={client => {
                  setCheckoutClients(previous => [...previous.filter(item => item.id !== client.id), client]);
                  selectCheckoutClient(client);
                  setShowNewClient(false);
                }} /></div>}

                {voucherType !== 'NONE' && <div data-no-enter-submit className="rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-600">
                  <div className="flex items-start justify-between gap-2">
                    {recipientError ? <p className="min-w-0 font-semibold text-amber-800">{recipientError}</p>
                      : <p className="min-w-0">{voucherType === 'FACTURA' ? 'Factura' : 'Boleta'} a nombre de <strong className="text-gray-900">{recipient.mode === 'BOLETA_SIMPLE' ? 'CONSUMIDOR FINAL' : recipient.name || '—'}</strong>{recipient.mode !== 'BOLETA_SIMPLE' && recipient.number ? ` · ${recipient.number}` : ''}</p>}
                    <button type="button" onClick={() => setEditRecipient(value => !value)} className="shrink-0 font-semibold text-primary-700 hover:underline">{editRecipient ? 'Listo' : 'Editar datos'}</button>
                  </div>
                  {editRecipient && <div className="mt-3"><BillingRecipientForm value={recipient} onChange={setRecipient} total={total} documentType={voucherType} disabled={checkoutBusy} heading="Datos del comprobante" /></div>}
                </div>}
              </section>

              {/* B · Pago (izquierda en escritorio) */}
              <section aria-label="Pago" className="space-y-4 px-4 pt-5 sm:px-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:py-5">
                {canSellOnCredit && <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="radiogroup" aria-label="Tipo de pago">
                  <button type="button" role="radio" aria-checked={!isCredit} onClick={() => setIsCredit(false)} className={`rounded-lg py-2 text-sm font-semibold ${!isCredit ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>Pago inmediato</button>
                  <button type="button" role="radio" aria-checked={isCredit} onClick={() => setIsCredit(true)} className={`rounded-lg py-2 text-sm font-semibold ${isCredit ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>A crédito</button>
                </div>}

                {!isCredit && splitPayments.length > 0 && <>
                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">Método de pago</p>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
                      {paymentMethods.map(method => {
                        const look = methodLook(method.name), Icon = look.icon, on = splitPayments[0]?.paymentMethodId === method.id;
                        return <button key={method.id} type="button" aria-pressed={on} onClick={() => chooseMainMethod(method.id)}
                          className={`rounded-xl border-2 px-1 pb-2 pt-2.5 text-center text-xs font-semibold transition-colors ${on ? 'border-primary-500 bg-primary-50 text-primary-800 ring-2 ring-primary-100' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`}>
                          <span className={`mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-lg text-white ${look.color}`}><Icon size={15} aria-hidden="true" /></span>
                          <span className="block truncate">{method.name}</span>
                        </button>;
                      })}
                    </div>
                  </div>

                  {(() => {
                    const row = splitPayments[0], cash = isCashLikeMethod(row.paymentMethodId), due = rowDue(0);
                    return <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{cash ? 'Monto recibido' : 'Monto'}</span>
                        <span className="hidden text-xs text-gray-400 sm:inline">Escribe y pulsa Enter</span>
                      </div>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-gray-400">S/</span>
                        <AmountInput ref={cashInputRef} aria-label={`${cash ? 'Monto recibido' : 'Monto'} en ${paymentMethodsById.get(row.paymentMethodId)?.name || 'el método elegido'}`}
                          value={row.amount} onFocus={event => event.target.select()} onValueChange={amount => updatePaymentRow(0, { amount })} placeholder="0.00"
                          className="w-full rounded-xl border-2 border-gray-200 bg-white py-3 pl-10 pr-36 text-2xl font-bold text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100" />
                        <button type="button" onClick={() => updatePaymentRow(0, { amount: due })} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-100">Exacto · S/ {due.toFixed(2)}</button>
                      </div>
                      {cash && due > 0 && <div className="mt-2 grid grid-cols-4 gap-2">
                        {quickCashAmounts(due).slice(0, 4).map(amount => <button key={amount} type="button" onClick={() => updatePaymentRow(0, { amount })}
                          className={`rounded-lg border py-2 text-sm font-bold ${Math.abs(row.amount - amount) < 0.005 ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`}>S/ {amount}</button>)}
                      </div>}
                    </div>;
                  })()}

                  {splitPayments.slice(1).map((row, offset) => { const idx = offset + 1; return (
                    <div key={idx} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                      <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-gray-600">Segundo pago</span>
                        <button type="button" aria-label="Quitar este método de pago" onClick={() => removePaymentRow(idx)} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"><X size={16} /></button></div>
                      <div className="flex flex-wrap gap-1.5">
                        {paymentMethods.map(method => <button key={method.id} type="button" aria-pressed={row.paymentMethodId === method.id} onClick={() => updatePaymentRow(idx, { paymentMethodId: method.id })}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${row.paymentMethodId === method.id ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white text-gray-600'}`}>{method.name}</button>)}
                      </div>
                      <div className="relative mt-2">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-400">S/</span>
                        <AmountInput aria-label={`Monto en ${paymentMethodsById.get(row.paymentMethodId)?.name || 'el segundo método'}`} value={row.amount} onFocus={event => event.target.select()}
                          onValueChange={amount => updatePaymentRow(idx, { amount })} placeholder="0.00" className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-base font-bold focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100" />
                      </div>
                    </div>); })}

                  <div role="status" className={`flex items-center justify-between gap-2 rounded-xl border-2 px-4 py-3 ${
                    paymentState.tone === 'complete' ? 'border-green-200 bg-green-50 text-green-700'
                      : paymentState.tone === 'change' ? 'border-blue-200 bg-blue-50 text-blue-700'
                      : paymentState.tone === 'missing' ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                    <span className="text-base font-extrabold">{paymentState.text}</span>
                    {paymentState.received !== undefined && <span className="text-xs font-semibold">Recibido S/ {paymentState.received.toFixed(2)}</span>}
                  </div>
                  {paymentState.suspicious && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Revisa el monto recibido: el vuelto sería S/ {paymentState.change?.toFixed(2)}.</p>}
                  {paymentMethods.length > 1 && splitPayments.length < 3 && <button type="button" onClick={addPaymentRow} className="text-sm font-semibold text-primary-700 hover:underline">+ Pagar con {splitPayments.length === 1 ? 'dos métodos (mixto)' : 'otro método'}</button>}
                </>}

                {isCredit && <>
                  {!clientId ? <div className="rounded-xl border-2 border-dashed border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
                    <p className="font-bold">Elige el cliente</p>
                    <p className="mt-1 text-xs">Búscalo por DNI, RUC o nombre <span className="lg:hidden">arriba</span><span className="hidden lg:inline">a la derecha</span>. Aquí aparecerán sus cuentas de crédito abiertas.</p>
                  </div> : <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Cuenta de crédito</span>
                      <span className="text-xs text-gray-400">{openAccounts.length ? `${openAccounts.length} abierta${openAccounts.length === 1 ? '' : 's'}` : 'Sin cuentas abiertas'}</span>
                    </div>
                    <div className="space-y-2">
                      {openAccounts.map(account => <button key={account.id} type="button" aria-pressed={creditAccountId === account.id} onClick={() => setCreditAccountId(account.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left ${creditAccountId === account.id ? 'border-orange-400 bg-orange-50 ring-2 ring-orange-100' : 'border-gray-200 bg-white hover:border-orange-300'}`}>
                        <span className="min-w-0"><span className="block truncate text-sm font-bold text-gray-900">{account.name || 'Sin nombre'}</span>
                          <span className="text-xs text-gray-500">Abierta el {new Date(account.createdAt).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', timeZone: 'America/Lima' })} · {account.saleIds.length} {account.saleIds.length === 1 ? 'venta' : 'ventas'}</span></span>
                        <span className="shrink-0 text-right text-xs font-bold text-orange-700">Debe<br /><span className="text-sm">S/ {account.pendingAmount.toFixed(2)}</span></span>
                      </button>)}
                      <div className={`rounded-xl border-2 px-3.5 py-2.5 ${creditAccountId === 'new' ? 'border-orange-400 bg-orange-50' : 'border-dashed border-gray-300 bg-white'}`}>
                        <button type="button" onClick={() => { setCreditAccountId('new'); }} className="text-sm font-bold text-gray-800">+ Nueva cuenta</button>
                        {creditAccountId === 'new' && <div data-no-enter-submit>
                          <input aria-label="Nombre de la cuenta de crédito" value={creditName} onChange={event => setCreditName(event.target.value)} placeholder="Nombre de la cuenta (ej. Arroz 2026)"
                            className="mt-2 w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                          <div className="mt-2 flex flex-wrap gap-1.5">{CROP_SUGGESTIONS.map(crop => <button key={crop} type="button" onClick={() => setCreditName(`${crop} ${new Date().getFullYear()}`)}
                            className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600 hover:border-orange-300">{crop}</button>)}</div>
                        </div>}
                      </div>
                    </div>
                  </div>}

                  <div className="rounded-xl border-2 border-orange-200 bg-orange-50 p-3.5">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-orange-900">
                      <input type="checkbox" checked={hasInitialPayment} onChange={event => setHasInitialPayment(event.target.checked)} className="h-4 w-4 accent-orange-600" /> El cliente deja un abono ahora
                    </label>
                    {hasInitialPayment && <div className="mt-2.5 space-y-2">
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-400">S/</span>
                        <AmountInput aria-label="Monto del abono" value={parseFloat(initialPaymentAmount) || 0} onValueChange={amount => setInitialPaymentAmount(amount ? String(amount) : '')} placeholder="0.00"
                          className="w-full rounded-lg border border-orange-200 bg-white py-2.5 pl-9 pr-3 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-orange-300" />
                      </div>
                      <div className="flex flex-wrap gap-1.5">{paymentMethods.map(method => <button key={method.id} type="button" aria-pressed={initialPaymentMethodId === method.id} onClick={() => setInitialPaymentMethodId(method.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${initialPaymentMethodId === method.id ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white text-gray-600'}`}>{method.name}</button>)}</div>
                      <p className="text-xs text-orange-800">El abono entra a la caja de hoy.</p>
                    </div>}
                    {creditPayment.error && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{creditPayment.error}</p>}
                  </div>
                  {voucherType !== 'NONE' && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Se registrarán la venta, el crédito y el abono. El comprobante quedará pendiente de emisión hasta configurar las cuotas fiscales.</p>}
                </>}
              </section>

              {/* C · Resumen (derecha, abajo en escritorio) */}
              <section aria-label="Resumen" className="px-4 py-5 sm:px-6 lg:col-start-2 lg:row-start-2 lg:border-l lg:border-gray-100 lg:bg-gray-50 lg:pt-4">
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm">
                  {!isCredit ? <>
                    <div className="flex justify-between py-1 text-gray-700"><span>Productos ({headerItemCount})</span><span>S/ {total.toFixed(2)}</span></div>
                    <div className="flex justify-between py-1 text-xs text-gray-500"><span>Base imponible S/ {headerBase.toFixed(2)}</span><span>IGV S/ {headerTax.toFixed(2)}</span></div>
                    <div className="mt-1.5 flex items-baseline justify-between border-t border-dashed border-gray-300 pt-2.5"><span className="text-xs font-bold tracking-wider text-gray-500">TOTAL</span><strong className="text-3xl font-extrabold tracking-tight text-gray-900">S/ {total.toFixed(2)}</strong></div>
                  </> : <>
                    <div className="flex justify-between py-1 text-gray-700"><span>Total de esta venta</span><span>S/ {total.toFixed(2)}</span></div>
                    <div className="flex justify-between py-1 text-gray-700"><span>Abono inicial</span><span>− S/ {creditPayment.deposit.toFixed(2)}</span></div>
                    <div className="mt-1.5 flex items-baseline justify-between border-t border-dashed border-gray-300 pt-2.5"><span className="text-xs font-bold tracking-wider text-gray-500">QUEDA A CRÉDITO</span><strong className="text-3xl font-extrabold tracking-tight text-orange-600">S/ {creditPayment.pending.toFixed(2)}</strong></div>
                    {selectedCredit && <div className="mt-2 flex justify-between gap-2 border-t border-gray-100 pt-2 text-xs"><span className="text-gray-600">Deuda de “{selectedCredit.name || 'la cuenta'}”</span><span className="font-bold text-orange-700">S/ {selectedCredit.pendingAmount.toFixed(2)} → S/ {(selectedCredit.pendingAmount + creditPayment.pending).toFixed(2)}</span></div>}
                    {creditLimit && <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${creditLimit.exceeded ? 'bg-red-50 text-red-800' : 'bg-gray-50 text-gray-600'}`} role={creditLimit.exceeded ? 'alert' : undefined}>
                      <div className="flex justify-between gap-2"><span>Límite de crédito</span><span className="font-semibold">S/ {creditLimit.limit.toFixed(2)}</span></div>
                      <div className="flex justify-between gap-2"><span>Disponible</span><span className={`font-bold ${creditLimit.exceeded ? 'text-red-700' : 'text-primary-700'}`}>S/ {creditLimit.available.toFixed(2)}</span></div>
                      {creditLimit.exceeded && <p className="mt-1 font-semibold">Esta venta supera el límite. Pide un abono inicial mayor o que un administrador amplíe el límite.</p>}
                    </div>}
                  </>}
                </div>
              </section>
              </div>
              </fieldset>}
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-gray-100 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
              {checkoutResult ? <div className="flex flex-wrap gap-2">
                {checkoutResult.error && checkoutResult.receiver && !checkoutResult.sale.isCredit && !checkoutResult.documents.some(document => ['SENDING', 'UNKNOWN', 'REJECTED'].includes(document.status)) && <button disabled={checkoutBusy} onClick={continueEmission} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-white disabled:opacity-50">Continuar emisión</button>}
                {ticketDocument && <button type="button" disabled={checkoutBusy} onClick={() => void printTicket()} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Printer size={18} aria-hidden="true" /> <span className="whitespace-nowrap"><span className="hidden sm:inline">Imprimir </span>ticket</span></button>}
                <button ref={newSaleRef} type="button" disabled={checkoutBusy} onClick={startNewSale} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-3 font-bold text-white hover:bg-primary-700 disabled:opacity-50"><ShoppingCart size={18} aria-hidden="true" /> Nueva venta</button>
              </div> : <>
              {voucherType !== 'NONE' && !isCredit && !fiscalReady && <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <p id="checkout-fiscal-block" role="alert">{fiscalBlockReason}</p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {canSwitchToFactura && <button type="button" disabled={checkoutBusy} onClick={() => chooseVoucher('FACTURA')} className="font-semibold underline">Cambiar a factura {fiscalStatus?.series?.FACTURA} · requiere RUC</button>}
                  <button type="button" disabled={checkoutBusy || billingConnection.isFetching} onClick={() => void billingConnection.refetch()} className="font-semibold underline disabled:opacity-50">Volver a comprobar</button>
                </div>
              </div>}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
                <button type="button" onClick={closeCheckout} disabled={checkoutBusy} className="hidden rounded-xl border border-gray-200 px-4 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 sm:inline-flex sm:items-center sm:gap-2">Cancelar <kbd className="rounded border border-gray-300 px-1.5 text-[10px] font-semibold text-gray-500">Esc</kbd></button>
                <p className="min-w-0 flex-1 text-sm text-gray-600" role="status">{recipientError && (isCredit || fiscalReady) ? <span className="text-amber-700">{recipientError}</span> : isCredit
                  ? (!clientId ? <span className="text-orange-700">Elige el cliente para registrar el crédito</span>
                    : creditNameMissing ? <span className="text-orange-700">Falta el nombre de la cuenta de crédito</span>
                    : creditLimit?.exceeded ? <span className="text-red-700">Supera el límite de crédito: disponible S/ {creditLimit.available.toFixed(2)}</span>
                    : <>{creditPayment.deposit > 0 ? <>Abono <strong className="text-gray-900">S/ {creditPayment.deposit.toFixed(2)}</strong> · </> : null}Saldo <strong className="text-orange-600">S/ {creditPayment.pending.toFixed(2)}</strong></>)
                  : <>{paymentState.received !== undefined && <>Recibido <strong className="text-gray-900">S/ {paymentState.received.toFixed(2)}</strong> · </>}<strong className={paymentState.tone === 'change' ? 'text-blue-700' : paymentState.tone === 'complete' ? 'text-green-700' : paymentState.tone === 'missing' ? 'text-orange-700' : 'text-red-700'}>{paymentState.text}</strong></>}</p>
                <button
                  onClick={confirmSale}
                  aria-describedby={voucherType !== 'NONE' && !isCredit && !fiscalReady ? 'checkout-fiscal-block' : undefined}
                  disabled={confirmDisabled}
                  className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 py-3.5 text-base font-extrabold text-white shadow-sm transition-colors disabled:opacity-50 sm:text-lg ${isCredit ? 'bg-orange-500 hover:bg-orange-600' : 'bg-primary-600 hover:bg-primary-700'}`}
                >
                  {isCredit ? <Landmark size={20} /> : <CreditCard size={20} />}
                  {checkoutBusy ? 'Procesando…' : isCredit ? `Registrar crédito · S/ ${total.toFixed(2)}` : voucherType === 'NONE' ? `Confirmar venta · S/ ${total.toFixed(2)}` : `Emitir ${voucherType === 'FACTURA' ? 'factura' : 'boleta'} · S/ ${total.toFixed(2)}`}
                </button>
              </div>
              </>}
            </div>
          </div>
        </div>
      )}
      <BillingPreviewModal isOpen={!!printPreview} onClose={() => setPrintPreview(null)} document={printPreview} />
      {/* Mobile overlay */}
      {cartOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-30"
          onClick={() => setCartOpen(false)}
        />
      )}

      {/* Mobile FAB — open cart */}
      <button
        onClick={() => setCartOpen(true)}
        className="lg:hidden fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 left-4 z-20 py-3.5 bg-gray-900 text-white rounded-2xl shadow-xl flex items-center justify-between px-5 active:scale-95 transition-transform"
      >
        <div className="flex items-center gap-3">
          <div className="relative">
            <ShoppingCart size={22} />
            {cart.length > 0 && (
              <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {cart.length > 9 ? '9+' : cart.length}
              </span>
            )}
          </div>
          <span className="font-semibold text-sm">
            {cart.length === 0 ? 'Carrito vacío' : `${cart.length} ${cart.length === 1 ? 'producto' : 'productos'}`}
          </span>
        </div>
        <span className="text-lg font-bold">S/ {total.toFixed(2)}</span>
      </button>
    </div>
  );
}

export interface PaginatedResponse<T> { data: T[]; total: number; }
export interface ApiResponse<T> { data: T; message: string; }

export interface Category { id: string; name: string; description?: string; isActive: boolean; parentId?: string; }
export interface ProductActiveIngredient { name: string; concentration?: string; }
export interface ProductCatalogImport { previousNames?: string[]; deduplication?: { canonicalProductId: string; canonicalSku?: string; inventoryConsolidated?: boolean; };  key: string; branchId: string; branchName: string; sourceFile: string; sourceDate: string; presentation: string; sources: string[]; pendingCategoryId: string; taxProposal?: string; taxConfiguration?: 'PROVISIONAL_GRAVADO' | 'SOURCE_EXCEL'; format?: 'SAUSAL_EXPORT'; sourceSku?: string; baseSalePrice?: number; offerSalePrice?: number; offerActive?: boolean; sourceStock?: number; sourceGeneralStock?: number; stockStatus?: 'IMPORTED' | 'IMPORTED_INACTIVE' | 'PENDING_NEGATIVE' | 'INACTIVE_SOURCE'; originalExportRow?: Record<string, string | number>; reviewNotes: string[]; originalRows: { source: string; quantity: string; lot: string; expiration: string; state: string; notes: string }[]; }
export interface Product { id: string; name: string; presentation?: string; description?: string; categoryId: string; unit: string; activeIngredient?: string; activeIngredients?: ProductActiveIngredient[]; taxType?: string; billingEnabled?: boolean; catalogStatus?: 'READY' | 'PENDING_REVIEW'; catalogImport?: ProductCatalogImport; prices: ProductPrice[]; tracksLot?: boolean; isActive: boolean; minSalePrice?: number; minMarginPercent?: number; location?: string; locations?: string[]; supplier?: string; control?: string; cultivo?: string; dosis?: string; imageUrl?: string; createdAt: string; updatedAt?: string; }
export interface ProductPrice { priceTierId: string; companyId?: string; branchId?: string; price: number; }
export interface CompanyBankAccount { type?: 'BANK' | 'YAPE' | 'PLIN'; bank: string; currency: 'PEN' | 'USD'; accountNumber: string; cci?: string; holder: string; isActive: boolean; }
export interface Company { id: string; name: string; ruc: string; address?: string; phone?: string; bankAccounts?: CompanyBankAccount[]; bankAccountsRevision?: number; isActive: boolean; logoUpdatedAt?: string; }
export interface PriceTier { id: string; name: string; description?: string; priority: number; isActive: boolean; purchaseMarkupPercent?: number; }
export interface Stock { id: string; productId: string; companyId: string; branchId?: string; quantity: number; lastUpdated: string; }
export interface BranchAvailabilityPrice { priceTierId: string; price: number; }
export interface StockConsultationBranch { branchId: string; branchCode: string; branchName: string; isCurrent: boolean; }
export interface BranchAvailability {
  branchId: string;
  branchCode: string;
  branchName: string;
  isCurrent: boolean;
  quantity: number;
  prices: BranchAvailabilityPrice[];
}
export interface StockAvailability {
  productId: string;
  productName: string;
  unit: string;
  branches: BranchAvailability[];
}
export type StockRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPATCHING'
  | 'IN_TRANSIT'
  | 'RECEIVING'
  | 'RECEIVED'
  | 'CANCELLED';
export interface StockRequestItem {
  productId: string;
  productName?: string;
  requestedQuantity: number;
  approvedQuantity?: number;
  lotAllocations?: {
    lotNumber: string;
    expirationDate?: string;
    quantity: number;
  }[];
}
export interface StockRequest {
  id: string;
  requestingBranchId: string;
  requestingBranchName?: string;
  sourceBranchId: string;
  sourceBranchName?: string;
  companyId: string;
  items: StockRequestItem[];
  status: StockRequestStatus;
  notes?: string;
  rejectionReason?: string;
  requestedBy: string;
  requestedByName?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  dispatchedByName?: string;
  dispatchedAt?: string;
  receivedByName?: string;
  receivedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}
export interface Client { id: string; branchId: string; name: string; documentNumber?: string; phone?: string; email?: string; address?: string; /** Código de ubigeo del distrito (6 dígitos). */ ubigeo?: string; /** Caserío o centro poblado. */ hamlet?: string; /** Deuda máxima en soles; ausente = sin límite. */ creditLimit?: number; isActive: boolean; }

export interface PaymentMethod { id: string; name: string; isActive: boolean; }
export interface SalePayment { paymentMethodId: string; paymentMethodName: string; amount: number; }
export interface Sale { id: string; noteSeries?: string; noteNumber?: number; noteNumberedAt?: string; companyId?: string; clientId?: string; items: SaleItem[]; total: number; voucherType: string; isCredit: boolean; payments: SalePayment[]; isCancelled?: boolean; cancelledBy?: string; cancelledAt?: string; cancelReason?: string; date: string; createdAt: string; }
export interface SaleItem { productId: string; productName?: string; companyId: string; quantity: number; priceTier: string; unitPrice: number; subtotal: number; unit?: string; taxType?: string; taxRate?: number; }
export interface Supplier { id: string; ruc: string; businessName: string; address?: string; phone?: string; isActive: boolean; }
export type PurchaseDocumentType = 'FACTURA' | 'BOLETA' | 'GUIA' | 'NOTA_CREDITO' | 'OTRO';
export type PurchaseReceptionStatus = 'PENDING' | 'PARTIAL' | 'RECEIVED';
export interface PurchaseItem { productId: string; productName?: string; quantity: number; receivedQty?: number; unitCost?: number; unitPriceSinIgv?: number; unitPriceConIgv?: number; flete?: number; otrosCostos?: number; precioVenta?: number; precioMinorista?: number; precioEspecial?: number; markupPercent?: number; markupMinoristaPercent?: number; markupEspecialPercent?: number; minMarginPercent?: number; lotNumber?: string; expirationDate?: string; }
export interface PurchaseReceptionItem { productId: string; productName?: string; quantity: number; }
export interface PurchaseReception { id?: string; date: string; receivedBy?: string; receivedByName?: string; notes?: string; items: PurchaseReceptionItem[]; }
export interface RemisionGuia { serie: string; correlativo: string; fecha: string; }
export interface Purchase { id: string; companyId: string; supplier: string; supplierId?: string; supplierRuc?: string; items: PurchaseItem[]; bonificationItems?: PurchaseItem[]; totalCost: number; totalCostUsd?: number; exchangeRate?: number; receptionStatus?: PurchaseReceptionStatus; receptions?: PurchaseReception[]; paymentType: 'CONTADO' | 'CREDITO' | 'PENDIENTE_ACUERDO'; paymentScheduleType?: 'SINGLE_DATE' | 'INSTALLMENTS' | 'PENDIENTE_ACUERDO'; dueDate?: string; date: string; createdAt: string; documentType?: PurchaseDocumentType; documentSeries?: string; documentNumber?: string; issueDate?: string; remisionGuia?: RemisionGuia; isHistorical?: boolean; purchaseOrderId?: string; purchaseOrderNumber?: string; }
export interface ProductLot { id: string; productId: string; companyId: string; lotNumber: string; expirationDate?: string; initialQuantity: number; currentQuantity: number; purchaseId?: string; receivedAt: string; isActive: boolean; }

export type PurchaseOrderStatus = 'PENDING' | 'APPROVED' | 'CANCELLED' | 'CONVERTED';
export type PurchaseOrderPaymentForm = 'CONTADO' | 'CREDITO' | 'LETRA';
export type PurchaseOrderTaxType = 'GRAVADO' | 'EXONERADO' | 'INAFECTO';
/** Line of a purchase order. Amounts are computed by the server: base (subtotal) + IGV = total. */
export interface PurchaseOrderItem { productId: string; productName: string; unit?: string; taxType: PurchaseOrderTaxType; quantity: number; unitPriceSinIgv: number; unitPriceConIgv: number; subtotal: number; igv: number; total: number; }
export interface PurchaseOrder {
  id: string; branchId: string; series: string; number: number; orderNumber: string; companyId: string;
  supplierId?: string; supplier: string; supplierRuc?: string; supplierContact?: string; supplierPhone?: string; supplierEmail?: string;
  issueDate: string; quotationValidUntil?: string; expectedDeliveryDate?: string; currency: 'PEN' | 'USD'; exchangeRate?: number; priceIncludesIgv: boolean;
  deliveryPlace?: string; deliveryAddress?: string; transport?: string; transportRuc?: string; transportAddress?: string;
  paymentForm: PurchaseOrderPaymentForm; creditDays?: number; requestedBy?: string; notes?: string;
  items: PurchaseOrderItem[]; subtotal: number; igv: number; total: number; status: PurchaseOrderStatus;
  approvedBy?: string; approvedByName?: string; approvedAt?: string; cancelledBy?: string; cancelledAt?: string; cancelReason?: string;
  convertedPurchaseId?: string; convertedAt?: string; createdBy?: string; createdByName?: string; createdAt?: string; updatedAt?: string;
}
/** Body of POST/PUT /purchase-orders. `unitPrice` carries IGV when `priceIncludesIgv` is true. */
export interface SavePurchaseOrder {
  companyId: string; supplierId?: string; supplier: string; supplierRuc?: string; supplierContact?: string; supplierPhone?: string; supplierEmail?: string;
  issueDate: string; quotationValidUntil?: string; expectedDeliveryDate?: string; currency?: 'PEN' | 'USD'; exchangeRate?: number; priceIncludesIgv?: boolean;
  deliveryPlace?: string; deliveryAddress?: string; transport?: string; transportRuc?: string; transportAddress?: string;
  paymentForm?: PurchaseOrderPaymentForm; creditDays?: number; requestedBy?: string; notes?: string;
  items: { productId: string; quantity: number; unitPrice: number; taxType?: PurchaseOrderTaxType }[];
}

export type QuoteStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CONVERTED';
export interface QuoteItem { billingEnabled?: boolean; productId: string; productName?: string; unit?: string; taxType?: string; taxRate?: number; companyId: string; quantity: number; priceTier: string; unitPrice: number; subtotal: number; }
export interface Quote { id: string; quoteNumber: string; series: string; number: number; companyId?: string; clientId?: string; clientName?: string; clientDetails?: { name: string; documentNumber?: string; address?: string; phone?: string; email?: string }; createdByName?: string; createdByEmail?: string; items: QuoteItem[]; total: number; notes?: string; status: QuoteStatus; issueDate: string; validUntil: string; convertedSaleId?: string; createdBy?: string; createdAt: string; }

export interface AccountPayableInstallment { id?: string; amount: number; dueDate: string; status: 'PENDING' | 'PAID'; paidDate?: string; paidAmountPen?: number; numeroUnico?: string; }
export interface AccountPayablePayment { id?: string; amount: number; paymentDate: string; codigoTransferencia: string; notes?: string; registeredBy?: string; registeredByName?: string; voucherUrl?: string; }
export interface AccountPayable { id: string; purchaseId: string; purchaseRef?: string; agreementId?: string; supplier: string; totalAmount: number; paidAmount: number; pendingAmount: number; status: 'PENDING' | 'PARTIAL' | 'PAID' | 'CONSOLIDATED'; paymentScheduleType: 'SINGLE_DATE' | 'INSTALLMENTS' | 'PENDIENTE_ACUERDO'; dueDate?: string; installments: AccountPayableInstallment[]; payments: AccountPayablePayment[]; currency?: 'PEN' | 'USD'; totalAmountPen?: number; numeroUnico?: string; createdBy?: string; createdAt: string; }
export interface APAlerts { overdue: AccountPayable[]; upcoming: AccountPayable[]; summary: { totalPending: number; totalOverdue: number; count: number }; }

export interface AgreementInvoice { apId: string; purchaseId?: string; purchaseRef?: string; amount: number; }
export interface AgreementInstallment { id?: string; amount: number; dueDate: string; status: 'PENDING' | 'PAID'; paidDate?: string; voucherUrl?: string; }
export interface AgreementPayment { id?: string; amount: number; paymentDate: string; codigoTransferencia: string; notes?: string; registeredBy?: string; registeredByName?: string; voucherUrl?: string; }
export interface PaymentAgreement { id: string; supplier: string; invoices: AgreementInvoice[]; totalAmount: number; paidAmount: number; pendingAmount: number; status: 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED'; paymentScheduleType: 'SINGLE_DATE' | 'INSTALLMENTS'; currency?: 'PEN' | 'USD'; dueDate?: string; installments: AgreementInstallment[]; payments: AgreementPayment[]; documentType?: 'FACTURA' | 'BOLETA'; documentSeries?: string; documentNumber?: string; remisionGuia?: RemisionGuia; notes?: string; cancellationReason?: string; cancelledAt?: string; createdAt: string; }
export interface Branch { id: string; code: string; name: string; address?: string; phone?: string; companyIds: string[]; defaultCompanyId?: string; billingSeriesCode?: string; sunatEstablishmentCode?: string; ubigeo?: string; isActive: boolean; isMain: boolean; }
export interface UserBranchAssignment { branchId: string; role: string; }
export interface User { id: string; username: string; email?: string; fullName: string; role: string; branchAssignments?: UserBranchAssignment[]; canTransferStock?: boolean; permissions?: Partial<Record<'cancelSales' | 'changePrices' | 'sellOnCredit' | 'viewCosts', boolean>>; isActive?: boolean; createdAt?: string; updatedAt?: string; }

export interface StockAdjustment { id: string; productId: string; companyId: string; type: 'INCREASE' | 'DECREASE'; mode?: 'INCREASE' | 'DECREASE' | 'SET'; movementKind?: 'ENTRY' | 'EXIT' | 'WASTE' | 'COUNT'; targetQuantity?: number; requestId?: string; quantity: number; reason: string; previousQuantity: number; newQuantity: number; adjustedBy?: string; date: string; createdAt: string; }

export interface CashRegisterEntry { id: string; type: 'INCOME' | 'EXPENSE'; category: 'SALE' | 'CREDIT_PAYMENT' | 'PURCHASE' | 'ADJUSTMENT' | 'OTHER' | 'OPERATING_EXPENSE' | 'WITHDRAWAL' | 'CAPITAL_CONTRIBUTION'; description: string; amount: number; amountFromRegister?: number; fundingNote?: string; paymentMethodId?: string; paymentMethodName?: string; referenceId?: string; referenceType?: string; voucherType: string; voucherSeries?: string; voucherNumber?: string; remisionGuia?: RemisionGuia; isDeleted: boolean; deletedBy?: string; deletedAt?: string; deleteReason?: string; editHistory: { previousAmount: number; newAmount: number; reason: string; editedBy: string; editedAt: string }[]; createdBy?: string; createdAt?: string; paymentGroupId?: string; paymentGroupTotal?: number; }
export interface CashRegister { id: string; date: string; openingBalance: number; status: 'OPEN' | 'CLOSED'; entries: CashRegisterEntry[]; closingBalance?: number; revision?: number; cashCount?: { expectedAmount: number; countedAmount: number; difference: number; methods: { key: string; name: string; income: number; expense: number; net: number; isCash: boolean }[] }; closedBy?: string; closedAt?: string; notes?: string; createdBy?: string; createdAt?: string; }

export interface CreditPayment { id: string; amount: number; paymentDate: string; paymentMethodId?: string; paymentMethodName?: string; cashRegisterEntryId?: string; notes?: string; receivedBy?: string; receivedByName?: string; paymentGroupId?: string; }
export interface CreditSaleDetail { saleId: string; date: string; total: number; items: { productId: string; productName: string; companyId: string; companyName: string; priceTier?: string; quantity: number; unitPrice: number; subtotal: number; }[]; }
export interface CreditAccount { id: string; branchId: string; clientId: string; name?: string; saleIds: string[]; saleDetails?: CreditSaleDetail[]; totalAmount: number; paidAmount: number; pendingAmount: number; status: 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED'; payments: CreditPayment[]; createdBy?: string; createdAt: string; }

export interface LoanItem { productId: string; productName?: string; companyId: string; companyName?: string; quantity: number; returnedQuantity: number; }
export interface LoanReturnItem { productId: string; productName?: string; companyId: string; companyName?: string; quantity: number; }
export interface LoanReturn { id?: string; items: LoanReturnItem[]; notes?: string; returnedBy?: string; date: string; }
export interface Loan { id: string; borrowerName: string; items: LoanItem[]; status: 'ACTIVE' | 'PARTIAL' | 'RETURNED'; returns: LoanReturn[]; notes?: string; date: string; createdBy?: string; createdAt: string; }

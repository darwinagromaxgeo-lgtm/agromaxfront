import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from '../../modules/auth/pages/LoginPage';
import { ProtectedRoute } from '../../modules/auth/components/ProtectedRoute';
import { Layout } from '../../shared/components/Layout';
import { AppLoading } from '../../shared/components/AppLoading';
import { useAuth } from '../providers/AuthProvider';
import { effectiveHome } from '../../shared/utils/accessPolicy';
import { useAppearanceSync } from '../../shared/branding/useAppearance';

const ProductsPage = lazy(() => import('../../modules/products/pages/ProductsPage').then(m => ({ default: m.ProductsPage })));
const PurchasesPage = lazy(() => import('../../modules/purchases/pages/PurchasesPage').then(m => ({ default: m.PurchasesPage })));
const NewPurchasePage = lazy(() => import('../../modules/purchases/pages/NewPurchasePage').then(m => ({ default: m.NewPurchasePage })));
const PurchaseDetailPage = lazy(() => import('../../modules/purchases/pages/PurchaseDetailPage').then(m => ({ default: m.PurchaseDetailPage })));
const PurchaseEditPage = lazy(() => import('../../modules/purchases/pages/PurchaseEditPage').then(m => ({ default: m.PurchaseEditPage })));
const PurchaseOrdersPage = lazy(() => import('../../modules/purchase-orders/pages/PurchaseOrdersPage').then(m => ({ default: m.PurchaseOrdersPage })));
const PurchaseOrderFormPage = lazy(() => import('../../modules/purchase-orders/pages/PurchaseOrderFormPage').then(m => ({ default: m.PurchaseOrderFormPage })));
const DespatchGuidesPage = lazy(() => import('../../modules/despatch-guides/pages/DespatchGuidesPage').then(m => ({ default: m.DespatchGuidesPage })));
const NewDespatchGuidePage = lazy(() => import('../../modules/despatch-guides/pages/NewDespatchGuidePage').then(m => ({ default: m.NewDespatchGuidePage })));
const SalesPage = lazy(() => import('../../modules/sales/pages/SalesPage').then(m => ({ default: m.SalesPage })));
const StockPage = lazy(() => import('../../modules/stock/pages/StockPage').then(m => ({ default: m.StockPage })));
const StockRequestsPage = lazy(() => import('../../modules/stock-requests/pages/StockRequestsPage').then(m => ({ default: m.StockRequestsPage })));
const ClientsPage = lazy(() => import('../../modules/clients/pages/ClientsPage').then(m => ({ default: m.ClientsPage })));
const CompaniesPage = lazy(() => import('../../modules/companies/pages/CompaniesPage').then(m => ({ default: m.CompaniesPage })));
const PriceTiersPage = lazy(() => import('../../modules/price-tiers/pages/PriceTiersPage').then(m => ({ default: m.PriceTiersPage })));
const CashRegisterPage = lazy(() => import('../../modules/cash-register/pages/CashRegisterPage').then(m => ({ default: m.CashRegisterPage })));
const CashRegisterHistoryPage = lazy(() => import('../../modules/cash-register/pages/CashRegisterHistoryPage').then(m => ({ default: m.CashRegisterHistoryPage })));
const CreditsPage = lazy(() => import('../../modules/credits/pages/CreditsPage').then(m => ({ default: m.CreditsPage })));
const ClientCreditDetailPage = lazy(() => import('../../modules/credits/pages/ClientCreditDetailPage').then(m => ({ default: m.ClientCreditDetailPage })));
const CategoriesPage = lazy(() => import('../../modules/categories/pages/CategoriesPage').then(m => ({ default: m.CategoriesPage })));
const UnitsPage = lazy(() => import('../../modules/units/pages/UnitsPage').then(m => ({ default: m.UnitsPage })));
const DashboardPage = lazy(() => import('../../modules/dashboard/pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const SettingsPage = lazy(() => import('../../modules/settings/pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const UsersPage = lazy(() => import('../../modules/users/pages/UsersPage').then(m => ({ default: m.UsersPage })));
const KardexPage = lazy(() => import('../../modules/kardex/pages/KardexPage').then(m => ({ default: m.KardexPage })));
const KardexProductDetailPage = lazy(() => import('../../modules/kardex/pages/KardexProductDetailPage').then(m => ({ default: m.KardexProductDetailPage })));
const AccountsPayablePage = lazy(() => import('../../modules/accounts-payable/pages/AccountsPayablePage').then(m => ({ default: m.AccountsPayablePage })));
const AgreementDetailPage = lazy(() => import('../../modules/accounts-payable/pages/AgreementDetailPage').then(m => ({ default: m.AgreementDetailPage })));
const POSPage = lazy(() => import('../../modules/pos/pages/POSPage').then(m => ({ default: m.POSPage })));
const QuotesPage = lazy(() => import('../../modules/quotes/pages/QuotesPage').then(m => ({ default: m.QuotesPage })));
const InvoicesPage = lazy(() => import('../../modules/invoices/pages/InvoicesPage').then(m => ({ default: m.InvoicesPage })));
const BillingPage = lazy(() => import('../../modules/billing/pages/BillingPage').then(m => ({ default: m.BillingPage })));
const BranchesPage = lazy(() => import('../../modules/branches/pages/BranchesPage').then(m => ({ default: m.BranchesPage })));

const BankAccountsPage = lazy(() => import('../../modules/settings/pages/BankAccountsPage').then(m => ({ default: m.BankAccountsPage })));

const Loading = AppLoading;

function RoleHome() {
  const { user, selectedBranch } = useAuth();
  return <Navigate to={effectiveHome(user, selectedBranch?.id)} replace />;
}

export function AppRoutes() {
  useAppearanceSync();
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<RoleHome />} />
        <Route path="dashboard" element={<Suspense fallback={<Loading />}><DashboardPage /></Suspense>} />
        <Route path="products" element={<Suspense fallback={<Loading />}><ProductsPage /></Suspense>} />
        <Route path="purchase/new" element={<Navigate to="/purchases/new" replace />} />
        <Route path="purchases" element={<Suspense fallback={<Loading />}><PurchasesPage /></Suspense>} />
        <Route path="purchases/new" element={<Suspense fallback={<Loading />}><NewPurchasePage /></Suspense>} />
        <Route path="purchases/:id" element={<Suspense fallback={<Loading />}><PurchaseDetailPage /></Suspense>} />
        <Route path="purchases/:id/edit" element={<Suspense fallback={<Loading />}><PurchaseEditPage /></Suspense>} />
        <Route path="purchase-orders" element={<Suspense fallback={<Loading />}><PurchaseOrdersPage /></Suspense>} />
        <Route path="purchase-orders/new" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><PurchaseOrderFormPage /></Suspense></ProtectedRoute>} />
        <Route path="purchase-orders/:id/edit" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><PurchaseOrderFormPage /></Suspense></ProtectedRoute>} />
        <Route path="purchases/:id/despatch-guide" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><NewDespatchGuidePage /></Suspense></ProtectedRoute>} />
        <Route path="despatch-guides" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><DespatchGuidesPage /></Suspense></ProtectedRoute>} />
        <Route path="pos" element={<Suspense fallback={<Loading />}><POSPage /></Suspense>} />
        <Route path="quotes" element={<Suspense fallback={<Loading />}><QuotesPage /></Suspense>} />
        <Route path="sales" element={<Suspense fallback={<Loading />}><SalesPage /></Suspense>} />
        <Route path="stock" element={<Suspense fallback={<Loading />}><StockPage /></Suspense>} />
        <Route path="stock-requests" element={<Suspense fallback={<Loading />}><StockRequestsPage /></Suspense>} />
        <Route path="cash-register" element={<Suspense fallback={<Loading />}><CashRegisterPage /></Suspense>} />
        <Route path="cash-register/history" element={<Suspense fallback={<Loading />}><CashRegisterHistoryPage /></Suspense>} />
        <Route path="credits" element={<Suspense fallback={<Loading />}><CreditsPage /></Suspense>} />
        <Route path="credits/client/:clientId" element={<Suspense fallback={<Loading />}><ClientCreditDetailPage /></Suspense>} />
        <Route path="clients" element={<Suspense fallback={<Loading />}><ClientsPage /></Suspense>} />
        <Route path="categories" element={<Suspense fallback={<Loading />}><CategoriesPage /></Suspense>} />
        <Route path="units" element={<Suspense fallback={<Loading />}><UnitsPage /></Suspense>} />
        <Route path="companies" element={<Suspense fallback={<Loading />}><CompaniesPage /></Suspense>} />
        <Route path="price-tiers" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><PriceTiersPage /></Suspense></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><SettingsPage /></Suspense></ProtectedRoute>} />
        <Route path="admin" element={<Navigate to="/settings" replace />} />
        <Route path="users" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><UsersPage /></Suspense></ProtectedRoute>} />
        <Route path="settings/bank-accounts" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><BankAccountsPage /></Suspense></ProtectedRoute>} />
        <Route path="branches" element={<ProtectedRoute roles={['ADMIN']}><Suspense fallback={<Loading />}><BranchesPage /></Suspense></ProtectedRoute>} />
        <Route path="kardex" element={<Suspense fallback={<Loading />}><KardexPage /></Suspense>} />
        <Route path="kardex/product/:productId" element={<Suspense fallback={<Loading />}><KardexProductDetailPage /></Suspense>} />
        <Route path="accounts-payable" element={<Suspense fallback={<Loading />}><AccountsPayablePage /></Suspense>} />
        <Route path="agreements/:id" element={<Suspense fallback={<Loading />}><AgreementDetailPage /></Suspense>} />
        <Route path="invoices" element={<Suspense fallback={<Loading />}><InvoicesPage /></Suspense>} />
        <Route path="billing" element={<Suspense fallback={<Loading />}><BillingPage /></Suspense>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadTs } from './helpers/loadTs.mjs';

const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake/build/pdfmake');
const load = relative => loadTs(fileURLToPath(new URL(`../src/${relative}`, import.meta.url)));
const { purchaseOrderLine, purchaseOrderTotals } = load('modules/purchase-orders/utils/purchaseOrderAmounts.ts');
const { emptyOrderForm, newOrderItem, orderToForm, validateOrderForm, orderFormToPayload, formAmounts } = load('modules/purchase-orders/utils/purchaseOrderForm.ts');
const { purchasePrefillFromOrder, orderConversionError } = load('modules/purchase-orders/utils/orderToPurchase.ts');
const { addDaysToDate, formatOrderDate } = load('modules/purchase-orders/utils/purchaseOrderLabels.ts');
const { buildPurchaseOrderPdf } = load('modules/purchase-orders/utils/purchaseOrderPdf.ts');
const { canAccessView } = load('shared/utils/accessPolicy.ts');

const id = '000000000000000000000001';
const productA = '000000000000000000000002';
const productB = '000000000000000000000003';

const order = (overrides = {}) => ({
  id, branchId: id, series: 'OC', number: 1, orderNumber: 'OC-000001', companyId: id, supplierId: id, supplier: 'Proveedor SAC', supplierRuc: '20123456789',
  supplierContact: 'Ana', supplierPhone: '999', supplierEmail: 'ventas@proveedor.pe', issueDate: '2026-12-01T00:00:00.000Z', currency: 'PEN', priceIncludesIgv: true,
  deliveryPlace: 'Almacén central', transport: 'Transportes Norte', transportRuc: '20999999999', paymentForm: 'CREDITO', creditDays: 30, requestedBy: 'Luis', notes: 'Entregar por la mañana',
  items: [
    { productId: productA, productName: 'Fertilizante 20-20-20', unit: 'saco', taxType: 'GRAVADO', quantity: 2, unitPriceSinIgv: 8.4746, unitPriceConIgv: 10, subtotal: 16.95, igv: 3.05, total: 20 },
    { productId: productB, productName: 'Semilla de maíz', unit: 'kg', taxType: 'EXONERADO', quantity: 1.5, unitPriceSinIgv: 4, unitPriceConIgv: 4, subtotal: 6, igv: 0, total: 6 },
  ],
  subtotal: 22.95, igv: 3.05, total: 26, status: 'APPROVED', approvedByName: 'Gerente', createdAt: '2026-12-01T15:00:00.000Z', ...overrides,
});

test('line amounts mirror the server math with and without IGV in the unit price', () => {
  assert.deepEqual(purchaseOrderLine(2, 10, 'GRAVADO', true), { subtotal: 16.95, igv: 3.05, total: 20 });
  assert.deepEqual(purchaseOrderLine(2, 10, 'GRAVADO', false), { subtotal: 20, igv: 3.6, total: 23.6 });
  assert.deepEqual(purchaseOrderLine(3, 5, 'EXONERADO', true), { subtotal: 15, igv: 0, total: 15 });
  assert.deepEqual(purchaseOrderLine(3, 5, 'INAFECTO', false), { subtotal: 15, igv: 0, total: 15 });
  assert.deepEqual(purchaseOrderTotals([{ subtotal: 16.95, igv: 3.05, total: 20 }, { subtotal: 15, igv: 0, total: 15 }]), { subtotal: 31.95, igv: 3.05, total: 35 });
  const form = { priceIncludesIgv: false, items: [newOrderItem({ productId: productA, quantity: '1.5', unitPrice: '10' })] };
  assert.equal(formAmounts(form).total, 17.7);
});

test('the form validates the same rules as the API, in Spanish', () => {
  const valid = { ...emptyOrderForm({ issueDate: '2026-12-01', companyId: id }), supplier: 'Proveedor', items: [newOrderItem({ productId: productA, quantity: '2', unitPrice: '10' })] };
  assert.equal(validateOrderForm(valid), null);
  assert.equal(validateOrderForm({ ...valid, companyId: '' }), 'Elige la empresa que compra');
  assert.equal(validateOrderForm({ ...valid, supplier: '  ' }), 'Indica el proveedor');
  assert.match(validateOrderForm({ ...valid, supplierRuc: '2012' }), /11 dígitos/);
  assert.match(validateOrderForm({ ...valid, supplierEmail: 'correo' }), /Correo/);
  assert.match(validateOrderForm({ ...valid, currency: 'USD' }), /tipo de cambio/);
  assert.equal(validateOrderForm({ ...valid, currency: 'USD', exchangeRate: '3.75' }), null);
  assert.match(validateOrderForm({ ...valid, paymentForm: 'LETRA', creditDays: '' }), /días de crédito/);
  assert.match(validateOrderForm({ ...valid, paymentForm: 'CREDITO', creditDays: '400' }), /días de crédito/);
  assert.equal(validateOrderForm({ ...valid, paymentForm: 'CREDITO', creditDays: '45' }), null);
  assert.match(validateOrderForm({ ...valid, transportRuc: '123' }), /transportista/);
  assert.match(validateOrderForm({ ...valid, items: [] }), /al menos un producto/);
  assert.match(validateOrderForm({ ...valid, items: [newOrderItem({ quantity: '1', unitPrice: '1' })] }), /Elige el producto de la línea 1/);
  assert.match(validateOrderForm({ ...valid, items: [newOrderItem({ productId: productA, quantity: '0', unitPrice: '1' })] }), /mayor a cero/);
  assert.match(validateOrderForm({ ...valid, items: [newOrderItem({ productId: productA, quantity: '1.2345', unitPrice: '1' })] }), /3 decimales/);
  assert.match(validateOrderForm({ ...valid, items: [newOrderItem({ productId: productA, quantity: '1', unitPrice: '' })] }), /precio unitario/);
  const twice = [newOrderItem({ productId: productA, quantity: '1', unitPrice: '1' }), newOrderItem({ productId: productA, quantity: '2', unitPrice: '1' })];
  assert.match(validateOrderForm({ ...valid, items: twice }), /dos veces/);
});

test('the payload sends real fields, credit days only on credit and the exchange rate only in dollars', () => {
  const form = { ...emptyOrderForm({ issueDate: '2026-12-01', companyId: id, requestedBy: ' Luis ' }), supplier: ' Proveedor ', creditDays: '30',
    items: [newOrderItem({ productId: productA, quantity: '2', unitPrice: '10.5', taxType: 'EXONERADO' })] };
  const payload = orderFormToPayload(form);
  assert.equal(payload.supplier, 'Proveedor');
  assert.equal(payload.requestedBy, 'Luis');
  assert.equal(payload.supplierId, undefined);
  assert.equal('creditDays' in payload, false);
  assert.equal('exchangeRate' in payload, false);
  assert.equal(payload.priceIncludesIgv, true);
  assert.deepEqual(payload.items, [{ productId: productA, quantity: 2, unitPrice: 10.5, taxType: 'EXONERADO' }]);
  const credit = orderFormToPayload({ ...form, currency: 'USD', exchangeRate: '3.7512', paymentForm: 'LETRA' });
  assert.equal(credit.creditDays, 30);
  assert.equal(credit.exchangeRate, 3.7512);
  assert.ok(!JSON.stringify(payload).includes('OC_META'));
});

test('editing an order restores the unit prices as they were typed', () => {
  const form = orderToForm(order());
  assert.equal(form.issueDate, '2026-12-01');
  assert.deepEqual(form.items.map(item => item.unitPrice), ['10', '4']);
  assert.equal(form.creditDays, '30');
  const net = orderToForm(order({ priceIncludesIgv: false }));
  assert.deepEqual(net.items.map(item => item.unitPrice), ['8.4746', '4']);
  assert.equal(validateOrderForm(form), null);
});

test('only approved orders convert, and the purchase is prefilled with prices without IGV', () => {
  assert.equal(orderConversionError(order()), null);
  assert.match(orderConversionError(order({ status: 'PENDING' })), /OC-000001 está pendiente/);
  assert.match(orderConversionError(order({ status: 'CONVERTED' })), /convertida/);
  const prefill = purchasePrefillFromOrder(order());
  assert.equal(prefill.companyId, id);
  assert.equal(prefill.supplierRuc, '20123456789');
  assert.equal(prefill.paymentType, 'CREDITO');
  assert.equal(prefill.creditDays, 30);
  assert.equal(prefill.total, 26);
  assert.equal(prefill.exchangeRate, null);
  assert.deepEqual(prefill.items, [
    { productId: productA, quantity: 2, taxType: 'GRAVADO', unitPriceSinIgv: 8.4746 },
    { productId: productB, quantity: 1.5, taxType: 'EXONERADO', unitPriceSinIgv: 4 },
  ]);
  // The purchase form rounds sin IGV × 1.18 to cents: the order's price with IGV comes back unchanged.
  assert.equal(Math.round(prefill.items[0].unitPriceSinIgv * 1.18 * 100) / 100, 10);
  const cash = purchasePrefillFromOrder(order({ paymentForm: 'CONTADO', creditDays: undefined, currency: 'USD', exchangeRate: 3.75 }));
  assert.equal(cash.paymentType, 'CONTADO');
  assert.equal(cash.creditDays, undefined);
  assert.equal(cash.currency, 'USD');
  assert.equal(cash.exchangeRate, 3.75);
});

test('calendar dates do not shift a day in Peru time', () => {
  assert.equal(formatOrderDate('2026-12-01T00:00:00.000Z'), '01/12/2026');
  assert.equal(formatOrderDate('2026-12-31'), '31/12/2026');
  assert.equal(addDaysToDate('2026-12-20', 15), '2027-01-04');
});

test('the A4 PDF carries the order, totals, conditions and signatures', async () => {
  const definition = buildPurchaseOrderPdf({ order: order(), company: { id, name: 'Agro Empresa SAC', ruc: '20600000001', address: 'Av. Principal 123' } });
  const text = JSON.stringify(definition.content);
  for (const fragment of ['ORDEN DE COMPRA', 'N° OC-000001', 'Proveedor SAC', 'RUC: 20123456789', 'Fertilizante 20-20-20', 'Exonerado de IGV', 'Crédito a 30 días', '31/12/2026', 'VEINTISEIS', 'Toda guía de remisión', 'Solicitado por', 'Aprobado por', 'Gerente', 'Entregar por la mañana']) {
    assert.ok(text.includes(fragment), fragment);
  }
  assert.equal(definition.pageSize, 'A4');
  assert.ok(!text.includes('#537c36'), 'No hard-coded Inquival green');
  const cancelled = buildPurchaseOrderPdf({ order: order({ status: 'CANCELLED', cancelReason: 'Sin stock' }) });
  assert.equal(cancelled.watermark.text, 'ANULADA');
  const bytes = await pdfMake.createPdf(definition).getBuffer();
  assert.ok(bytes.length > 5000);
});

test('purchase orders open for the profiles that read purchases; only administrators create or edit them', () => {
  for (const route of ['/purchase-orders', '/purchase-orders/new', `/purchase-orders/${id}/edit`]) assert.equal(canAccessView('ADMIN', route), true, route);
  assert.equal(canAccessView('CONTABILIDAD', '/purchase-orders'), true);
  for (const route of ['/purchase-orders/new', `/purchase-orders/${id}/edit`]) assert.equal(canAccessView('CONTABILIDAD', route), false, route);
  for (const role of ['VENDEDOR', 'ALMACENERO']) {
    for (const route of ['/purchase-orders', '/purchase-orders/new']) assert.equal(canAccessView(role, route), false, `${role} ${route}`);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadTs } from './helpers/loadTs.mjs';

const cash = loadTs(fileURLToPath(new URL('../src/modules/cash-register/utils/cashSummary.ts', import.meta.url)));
const labels = loadTs(fileURLToPath(new URL('../src/modules/cash-register/utils/cashLabels.ts', import.meta.url)));
const ap = loadTs(fileURLToPath(new URL('../src/modules/accounts-payable/utils/apAmounts.ts', import.meta.url)));

test('cash detection accepts renamed cash methods and honours an explicit flag', () => {
  for (const name of ['Efectivo', 'EFECTIVO MVP', '  efectivo  caja ', 'Efectivo soles', 'Cash']) assert.equal(cash.isCashMethodName(name), true, name);
  for (const name of ['Yape', 'Transferencia', 'Efectivo USD', 'Efectivo dólares', 'Pago en efectivo']) assert.equal(cash.isCashMethodName(name), false, name);
  assert.equal(cash.isCashPaymentMethod({ name: 'Caja chica', isCash: true }), true);
  assert.equal(cash.isCashPaymentMethod({ name: 'Efectivo', isCash: false }), false);
  assert.equal(cash.isCashPaymentMethod({ name: 'Billetes', kind: 'CASH' }), true);
  assert.equal(cash.isCashPaymentMethod(null), false);
  assert.equal(cash.cashMethodKey('Efectivo MVP'), cash.cashMethodKey('efectivo'));
});

test('cash entries show their receipt', () => {
  assert.equal(labels.entryVoucherLabel({ voucherType: 'BOLETA', voucherSeries: 'B001', voucherNumber: '00000012' }), 'Boleta B001-00000012');
  assert.equal(labels.entryVoucherLabel({ voucherType: 'NONE', voucherSeries: 'NV01', voucherNumber: '00000003' }), 'Nota de venta NV01-00000003');
  assert.equal(labels.entryVoucherLabel({ voucherType: 'NONE' }), '');
});

test('USD payables keep their balance in dollars and are paid in soles at the purchase rate', () => {
  const fresh = { currency: 'USD', status: 'PENDING', totalAmount: 100, totalAmountPen: 370, paidAmount: 0, pendingAmount: 100, payments: [] };
  assert.equal(ap.apPendingInCurrency(fresh), 100);
  assert.equal(ap.apPendingInPen(fresh), 370);
  assert.equal(ap.apAmountInPen(fresh, 50, 3.9), 185, 'stored rate wins over the reference rate');

  // Legacy record: pendingAmount holds the PEN remainder after a payment of S/ 185.
  const legacy = { ...fresh, status: 'PARTIAL', paidAmount: 185, pendingAmount: 185, payments: [{ amount: 185 }] };
  assert.equal(ap.apPendingInCurrency(legacy), 50);
  assert.equal(ap.apPendingInPen(legacy), 185);

  const noRate = { currency: 'USD', status: 'PENDING', totalAmount: 10, paidAmount: 0, pendingAmount: 10, payments: [] };
  assert.equal(ap.apAmountInPen(noRate, 10, 3.75), 37.5);
  assert.equal(ap.apAmountInPen(noRate, 10), undefined);
  assert.equal(ap.apPendingInCurrency({ ...fresh, status: 'PAID' }), 0);
});

test('totals never add dollars to soles', () => {
  const totals = ap.sumByCurrency([{ amount: 10.1, currency: 'PEN' }, { amount: 20.2 }, { amount: 5, currency: 'USD' }]);
  assert.deepEqual(totals, { PEN: 30.3, USD: 5 });
  assert.equal(ap.formatCurrencyTotals(totals), 'S/ 30.30 + $ 5.00');
  assert.equal(ap.formatCurrencyTotals({ PEN: 0, USD: 7 }), '$ 7.00');
  assert.equal(ap.formatCurrencyTotals({ PEN: 0, USD: 0 }), 'S/ 0.00');
});

test('due dates keep their calendar day regardless of the UTC midnight value', () => {
  const formatted = ap.formatDueDate('2026-03-01T00:00:00.000Z', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: undefined });
  assert.match(formatted, /01\/03\/2026/);
  assert.equal(ap.formatDueDate(undefined), '-');
});

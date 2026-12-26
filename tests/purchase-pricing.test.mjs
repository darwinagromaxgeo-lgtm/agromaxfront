import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadTs } from './helpers/loadTs.mjs';

const { emptyPurchaseItem, purchasePriceFromMarkup, recalculatePurchaseItem } = loadTs(
  fileURLToPath(new URL('../src/modules/purchases/utils/purchasePricing.ts', import.meta.url)),
);

test('rounds suggested prices to the specified whole sol and preserves prices already whole', () => {
  assert.equal(purchasePriceFromMarkup(87.5, 15, 5, 'EXACT'), 100.62);
  assert.equal(purchasePriceFromMarkup(87.5, 15, 5, 'DOWN'), 100);
  assert.equal(purchasePriceFromMarkup(87.5, 15, 5, 'UP'), 101);
  assert.equal(purchasePriceFromMarkup(87.5, 20, 5, 'DOWN'), 105);
  assert.equal(purchasePriceFromMarkup(87.5, 20, 5, 'UP'), 105);
});

test('keeps the decimal amount when rounding down would cross the sale floor or remove the price', () => {
  assert.equal(purchasePriceFromMarkup(87.5, 5, 5, 'DOWN'), 91.88);
  assert.equal(purchasePriceFromMarkup(0.5, 10, 0, 'DOWN'), 0.55);
  assert.equal(purchasePriceFromMarkup(0, 20, 5, 'UP'), 0);
});

test('rounds suggested prices only and converts the cost to soles first', () => {
  const item = {
    ...emptyPurchaseItem(),
    taxType: 'EXONERADO', unitPriceSinIgv: 25,
    precioMinorista: 100.62, precioMinoristaMode: 'direct',
  };
  const result = recalculatePurchaseItem(item, 3.5, true, 'DOWN');
  assert.equal(result.unitPriceConIgv, 25);
  assert.equal(result.costoAdquisicion, 87.5);
  assert.equal(result.precioVenta, 105);
  assert.equal(result.precioMinorista, 100.62);
  assert.equal(result.precioEspecial, 96);
});

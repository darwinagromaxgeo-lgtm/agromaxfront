import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadTs } from './helpers/loadTs.mjs';

const load = path => loadTs(fileURLToPath(new URL(`../src/${path}`, import.meta.url)));
const { stockValuationSubtotal, stockValuationTotal } = load('modules/stock/utils/stockValuation.ts');
const { commercialCatalogRows } = load('modules/products/utils/commercialCatalog.ts');
const { buildCommercialCatalogPdf } = load('modules/products/utils/commercialCatalogPdf.ts');
const pdfMake = createRequire(import.meta.url)('pdfmake/build/pdfmake');

test('valuation totals use quantity and documented cost, with missing costs kept apart', () => {
  const rows = [
    { quantity: 12, purchase: { unitCost: 87.5 } },
    { quantity: 5 },
    { quantity: 2.5, purchase: { unitCost: 3.33 } },
  ];
  assert.equal(stockValuationSubtotal(rows[1]), undefined);
  assert.equal(stockValuationTotal(rows), 1058.33);
});

const categories = [{ id: 'parent', name: 'Fertilizantes' }, { id: 'child', name: 'Foliar', parentId: 'parent' }];
const product = { id: 'x', name: 'Fertilizante Fóliar', categoryId: 'child', unit: 'L', isActive: true, prices: [
  { priceTierId: 'retail', companyId: 'co', price: 99 },
  { priceTierId: 'retail', companyId: 'co', branchId: 'sausal', price: 100.62 },
  { priceTierId: 'retail', companyId: 'co', branchId: 'paijan', price: 110 },
] };

test('the catalog includes descendants and uses the POS price of the selected branch', () => {
  const rows = commercialCatalogRows(
    [product, { ...product, id: 'inactive', isActive: false }, { ...product, id: 'pending', catalogStatus: 'PENDING_REVIEW' }],
    categories, { companyId: 'co', branchId: 'sausal', tierId: 'retail', categoryId: 'parent', search: 'foliar' },
  );
  assert.deepEqual(rows.map(({ id, price }) => [id, price]), [['x', 100.62]]);
});

test('a catalog without prices produces a PDF without sale or cost columns', async () => {
  const rows = commercialCatalogRows([product], categories, { companyId: 'co', branchId: 'sausal', categoryId: '', search: '' });
  const options = { company: { name: 'Agromax' }, branchName: 'Sausal', date: '26/12/2026', rows, includeImages: false };
  const definition = buildCommercialCatalogPdf(options);
  const body = definition.content.find(item => item.table).table.body;
  assert.deepEqual(body[0].map(cell => cell.text), ['Producto', 'Categoría', 'Presentación']);
  assert.equal(rows[0].price, undefined);
  const file = await pdfMake.createPdf(definition).getBuffer();
  assert.match(Buffer.from(file).subarray(0, 5).toString(), /^%PDF-/);
});

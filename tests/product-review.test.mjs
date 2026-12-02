import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire, Module } from 'node:module';
import { randomUUID } from 'node:crypto';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
const base = fileURLToPath(new URL('../', import.meta.url));
const delay = () => new Promise(resolve => setTimeout(resolve, 5));
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : (node?.children || []).map(text).join('');
function loader(api) {
  const cache = new Map();
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename).exports;
    const loaded = new Module(filename); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename)); cache.set(filename, loaded);
    const originalRequire = loaded.require.bind(loaded);
    loaded.require = specifier => {
      if (specifier === 'react-hot-toast') return { success() {}, error() {} };
      if (specifier.startsWith('.')) {
        const target = path.resolve(path.dirname(filename), specifier);
        if (target === path.join(base, 'src/shared/services/api')) return { api };
        const dependency = [target + '.ts', target + '.tsx'].find(existsSync);
        if (dependency) return load(dependency);
      }
      return originalRequire(specifier);
    };
    loaded._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
    return loaded.exports;
  };
  return load;
}

async function harness(t, canManage = true) {
  const branch = { id: 'sausal', name: 'Sausal', companyIds: ['company'], defaultCompanyId: 'company' };
  const companies = [{ id: 'company', name: 'Agromax', isActive: true }];
  const tiers = [{ id: 'minorista', name: 'Minorista', priority: 1, isActive: true }];
  const categories = [{ id: 'category', name: 'Foliares', isActive: true }];
  const state = { product: { id: 'product', name: 'Mibeknock — 1 L', categoryId: 'category', unit: 'UND', taxType: 'GRAVADO', isActive: true, prices: [], catalogStatus: 'PENDING_REVIEW', updatedAt: '2026-11-01T00:00:00.000Z' }, price: null, quantity: 0, fail: false, conflict: false, failRead: false };
  const writes = [], reads = [];
  const wrap = data => ({ data: { data } });
  const row = () => ({ product: structuredClone(state.product), quantity: state.quantity, price: state.price, priceScope: 'BRANCH', dataStatus: state.price ? 'COMPLETE' : 'PENDING', stockStatus: state.quantity > 0 ? 'AVAILABLE' : 'EMPTY', pending: state.price ? [] : [{ code: 'PRICE', label: 'Falta precio' }] });
  const api = {
    get: async (route, options = {}) => {
      reads.push({ route, params: options.params });
      if (route === '/products/catalog-review') {
        if (state.failRead) throw Error('Sin conexión');
        const item = row();
        const data = options.params?.status === 'ALL' || item.pending.length ? [item] : [];
        return wrap({ data, total: data.length, summary: { active: 1, pending: item.pending.length ? 1 : 0, complete: item.pending.length ? 0 : 1, withoutStock: state.quantity ? 0 : 1 } });
      }
      if (route.startsWith('/stock/company/')) return wrap({ data: [{ productId: 'product', quantity: state.quantity }], total: 1 });
      if (route === '/product-lots') return wrap([]);
      throw Error('Unexpected read ' + route);
    },
    put: async (route, input) => {
      writes.push({ route, input: structuredClone(input) });
      if (state.fail) throw { response: { status: 500, data: { message: 'No se pudieron guardar los datos' } } };
      if (state.conflict || input.expectedUpdatedAt !== state.product.updatedAt) throw { response: { status: 409, data: { message: 'Otro usuario modificó este producto' } } };
      if (input.price !== undefined) state.price = input.price;
      for (const key of ['categoryId', 'unit', 'taxType']) if (input[key] !== undefined) state.product[key] = input[key];
      state.product.updatedAt = new Date().toISOString(); state.product.catalogStatus = state.price ? 'READY' : 'PENDING_REVIEW';
      return wrap({ product: state.product, pending: row().pending });
    },
    post: async (route, input) => {
      assert.equal(route, '/stock-adjustments/batch');
      writes.push({ route, input: structuredClone(input) });
      assert.equal(input.items[0].expectedQuantity, state.quantity);
      state.quantity = input.items[0].quantity;
      return wrap({ requestId: input.requestId, adjustments: [{ id: 'count' }], unchangedProductIds: [] });
    },
  };
  const { PendingProductsPanel } = loader(api)(path.join(base, 'src/modules/products/components/PendingProductsPanel.tsx'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  let tree;
  const render = selectedBranch => React.createElement(QueryClientProvider, { client }, React.createElement(PendingProductsPanel, { key: selectedBranch.id, branch: selectedBranch, companies, tiers, categories, units: [{ value: 'UND', label: 'Unidad' }], canManage }));
  const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await delay(); }); };
  await act(async () => { tree = TestRenderer.create(render(branch)); }); await settle();
  t.after(() => { act(() => tree.unmount()); client.clear(); });
  const button = label => { const node = tree.root.findAllByType('button').find(node => text(node).trim() === label); assert.ok(node, label); return node; };
  const click = async label => { await act(async () => button(label).props.onClick()); await settle(); };
  const change = async (label, value) => { await act(async () => tree.root.findByProps({ 'aria-label': label }).props.onChange({ target: { value } })); await settle(); };
  const submit = async () => { await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} })); await settle(); };
  return { tree, state, writes, reads, button, click, change, submit, settle, switchBranch: async () => { await act(async () => tree.update(render({ ...branch, id: 'paijan', name: 'Paiján' }))); await settle(); } };
}

test('the panel explains missing prices separately from zero stock, completes a branch price and refreshes the list', async t => {
  const h = await harness(t);
  assert.ok(text(h.tree.root).includes('Falta precio')); assert.ok(text(h.tree.root).includes('Sin stock'));
  await h.click('Completar datos');
  assert.equal(h.button('Guardar datos').props.disabled, true);
  await h.change('Precio de venta', '55');
  await h.submit();
  assert.deepEqual(h.writes[0], { route: '/products/product/catalog-completion', input: { branchId: 'sausal', companyId: 'company', priceTierId: 'minorista', expectedUpdatedAt: '2026-11-01T00:00:00.000Z', price: 55 } });
  assert.equal(h.state.quantity, 0, 'Completing data never creates inventory');
  assert.equal(h.tree.root.findAllByProps({ role: 'dialog' }).length, 0);
  assert.ok(text(h.tree.root).includes('No hay productos que coincidan'));
  await h.change('Estado de los datos', 'ALL');
  assert.ok(text(h.tree.root).includes('Datos completos')); assert.ok(text(h.tree.root).includes('Sin stock'));
});

test('save errors retain typed fields, and conflicts require explicitly loading and reviewing the current version', async t => {
  const h = await harness(t); await h.click('Completar datos'); await h.change('Precio de venta', '70');
  h.state.fail = true; await h.submit();
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio de venta' }).props.value, '70');
  assert.ok(text(h.tree.root).includes('No se pudieron guardar los datos'));
  h.state.fail = false; h.state.conflict = true; h.state.product.updatedAt = '2026-11-02T00:00:00.000Z';
  await h.submit(); assert.equal(h.button('Guardar datos').props.disabled, true);
  const writes = h.writes.length; await h.submit(); assert.equal(h.writes.length, writes);
  h.state.conflict = false; await h.click('Cargar datos actuales y revisar');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio de venta' }).props.value, '');
  await h.change('Precio de venta', '75'); await h.submit();
  assert.equal(h.writes.at(-1).input.expectedUpdatedAt, '2026-11-02T00:00:00.000Z');
});

test('the count action uses the existing stock form, expected balance and audit reason, then refreshes the panel', async t => {
  const h = await harness(t); await h.click('Registrar conteo');
  await h.change('Stock físico final de Mibeknock — 1 L', '4');
  await h.submit();
  const write = h.writes[0]; assert.equal(write.route, '/stock-adjustments/batch');
  assert.equal(write.input.companyId, 'company'); assert.equal(write.input.reason, 'Conteo físico de inventario');
  assert.deepEqual(write.input.items.map(item => [item.productId, item.type, item.quantity, item.expectedQuantity, item.movementKind]), [['product', 'SET', 4, 0, 'COUNT']]);
  assert.equal(h.state.price, null); assert.equal(h.state.quantity, 4);
  assert.ok(text(h.tree.root).includes('Con stock')); assert.ok(text(h.tree.root).includes('Falta precio'));
});

test('filters reach the server and changing branches closes the previous branch form', async t => {
  const h = await harness(t);
  await h.change('Motivo pendiente', 'PRICE'); await h.change('Stock de pendientes', 'EMPTY');
  const request = h.reads.filter(read => read.route === '/products/catalog-review').at(-1);
  assert.equal(request.params.reason, 'PRICE'); assert.equal(request.params.availability, 'EMPTY');
  await h.click('Completar datos'); await h.change('Precio de venta', '90');
  await h.switchBranch();
  assert.equal(h.tree.root.findAllByProps({ role: 'dialog' }).length, 0);
  assert.equal(h.writes.length, 0); assert.ok(text(h.tree.root).includes('Por completar · Paiján'));
});

test('read-only users see the pending reasons without actions to change data or stock', async t => {
  const h = await harness(t, false);
  assert.ok(text(h.tree.root).includes('Falta precio'));
  assert.equal(h.tree.root.findAllByType('button').some(node => text(node).includes('Completar datos') || text(node).includes('Registrar conteo')), false);
  assert.equal(h.writes.length, 0);
});


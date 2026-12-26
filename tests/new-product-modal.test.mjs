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
      if (specifier.endsWith('/useDebounce')) return { useDebounce: value => value };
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

async function harness(t) {
  const branch = { id: 'sausal', name: 'Sausal', companyIds: ['company'], defaultCompanyId: 'company' };
  const companies = [{ id: 'company', name: 'Agromax', isActive: true }];
  const categories = [{ id: 'category', name: 'Foliares', isActive: true }];
  const tiers = [{ id: 'retail', name: 'Minorista', priority: 1, isActive: true }, { id: 'wholesale', name: 'Mayorista', priority: 2, isActive: true }];
  const writes = [], created = [], state = { fail: false, existing: [] }; let closes = 0;
  const api = {
    get: async (route, config = {}) => {
      assert.equal(route, '/products');
      const matches = state.existing.filter(product => product.isActive === config.params.isActive && new RegExp(config.params.search || '', 'i').test(product.name));
      return { data: { data: { data: matches, total: matches.length } } };
    },
    post: async (route, input) => {
      assert.equal(route, '/products'); writes.push(structuredClone(input));
      if (state.fail) throw { response: { status: 500, data: { message: ['No se pudo guardar el producto'] } } };
      return { data: { data: { ...input, id: 'created', catalogStatus: input.saveAsPending ? 'PENDING_REVIEW' : 'READY' } } };
    },
  };
  const { NewProductModal } = loader(api)(path.join(base, 'src/modules/products/components/NewProductModal.tsx'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  let tree;
  const render = selected => React.createElement(QueryClientProvider, { client }, React.createElement(NewProductModal, { branch: selected, companies, categories, tiers, units: [{ value: 'Bolsa', label: 'Bolsa' }, { value: 'Unidad', label: 'Unidad' }], onClose: () => closes++, onCreated: product => created.push(product) }));
  const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await delay(); }); };
  await act(async () => { tree = TestRenderer.create(render(branch)); }); await settle();
  t.after(() => { act(() => tree.unmount()); client.clear(); });
  const button = label => { const node = tree.root.findAllByType('button').find(node => text(node).trim() === label); assert.ok(node, label); return node; };
  const change = async (label, value, checkbox = false) => { await act(async () => tree.root.findByProps({ 'aria-label': label }).props.onChange({ target: checkbox ? { checked: value } : { value } })); await settle(); };
  const submit = async () => { await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} })); await settle(); };
  const click = async label => { await act(async () => button(label).props.onClick()); await settle(); };
  const fill = async () => { await change('Nombre y presentación', 'Producto nuevo — 1 L'); await change('Categoría del nuevo producto', 'category'); await change('IGV del nuevo producto', 'EXONERADO'); await change('Precio principal del nuevo producto', '55'); };
  return { tree, state, writes, created, closes: () => closes, button, change, submit, click, fill, settle, switchBranch: async different => { await act(async () => tree.update(render(different ? { ...branch, id: 'paijan', name: 'Paiján' } : branch))); await settle(); } };
}

test('the quick form puts the sale fields first and keeps optional sections and save actions apart', async t => {
  const h = await harness(t);
  const content = text(h.tree.root.findByType('form'));
  assert.ok(content.indexOf('Precio de venta') < content.indexOf('Descripción'));
  assert.ok(content.indexOf('Stock inicial') < content.indexOf('Ingredientes activos'));
  assert.ok(h.tree.root.findAllByType('details').every(details => !details.props.open));
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Unidad del nuevo producto' }).props.value, 'Unidad', 'Do not default to the first alphabetical unit');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'IGV del nuevo producto' }).props.value, 'PENDIENTE');
  assert.equal(h.button('Crear producto').props.form, h.tree.root.findByType('form').props.id, 'The fixed footer submits the same form');
  assert.equal(h.tree.root.findAllByType('input').some(input => input.props.placeholder === 'Nombre del proveedor...'), false);
});

test('ready creation sends one branch price, the explicit initial stock, and optional details', async t => {
  const h = await harness(t); await h.fill();
  await h.change('Stock inicial del nuevo producto', '10'); await h.change('Precio Mayorista del nuevo producto', '50');
  await h.change('Control del nuevo producto', 'Fungicida'); await h.change('Cultivo del nuevo producto', 'Arroz');
  await h.submit();
  assert.equal(h.writes.length, 1); const input = h.writes[0];
  assert.equal(input.name, 'Producto nuevo — 1 L'); assert.equal(input.branchId, 'sausal'); assert.equal(input.unit, 'Unidad'); assert.equal(input.taxType, 'EXONERADO');
  assert.deepEqual(input.prices, [{ priceTierId: 'retail', price: 55, companyId: 'company', branchId: 'sausal' }, { priceTierId: 'wholesale', price: 50, companyId: 'company', branchId: 'sausal' }]);
  assert.deepEqual(input.initialStocks, [{ companyId: 'company', quantity: 10 }]); assert.equal(input.control, 'Fungicida'); assert.equal(input.cultivo, 'Arroz');
  assert.equal(input.saveAsPending, undefined); assert.equal(h.created[0].catalogStatus, 'READY');
});

test('a name can be saved as pending without inventing a category, tax, price or inventory', async t => {
  const h = await harness(t); await h.change('Nombre y presentación', 'Pendiente — 500 g'); await h.click('Guardar pendiente');
  assert.equal(h.writes.length, 1); assert.equal(h.writes[0].saveAsPending, true); assert.equal(h.writes[0].categoryId, undefined);
  assert.equal(h.writes[0].taxType, 'PENDIENTE'); assert.deepEqual(h.writes[0].prices, []); assert.equal(h.writes[0].initialStocks, undefined);
  assert.equal(h.created[0].catalogStatus, 'PENDING_REVIEW');
});

test('required data and invalid numbers have inline errors, while a complete zero-stock product remains valid', async t => {
  const h = await harness(t); await h.submit();
  for (const field of ['Nombre y presentación', 'Categoría del nuevo producto', 'IGV del nuevo producto', 'Precio principal del nuevo producto']) assert.equal(h.tree.root.findByProps({ 'aria-label': field }).props['aria-invalid'], true);
  assert.equal(h.writes.length, 0);
  await h.fill(); await h.change('Stock inicial del nuevo producto', '-1'); await h.click('Guardar pendiente');
  assert.equal(h.writes.length, 0); assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props['aria-invalid'], true);
  await h.change('Stock inicial del nuevo producto', '0'); await h.submit();
  assert.equal(h.writes.length, 1); assert.equal(h.writes[0].initialStocks, undefined); assert.equal(h.created[0].catalogStatus, 'READY');
});

test('server failures preserve the name, price and stock without closing the form', async t => {
  const h = await harness(t); await h.fill(); await h.change('Stock inicial del nuevo producto', '6'); h.state.fail = true; await h.submit();
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio principal del nuevo producto' }).props.value, '55');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props.value, '6');
  assert.ok(text(h.tree.root).includes('No se pudo guardar el producto')); assert.equal(h.created.length, 0); assert.equal(h.closes(), 0);
});

test('an existing product blocks duplicate creation and offers a separate tab to inspect its record', async t => {
  const h = await harness(t); h.state.existing = [{ id: 'existing', name: 'Producto duplicado — 1 L', isActive: true }];
  await h.change('Nombre y presentación', 'Producto duplicado — 1 L');
  assert.ok(text(h.tree.root).includes('Este producto ya está registrado')); assert.equal(h.button('Crear producto').props.disabled, true); assert.equal(h.button('Guardar pendiente').props.disabled, true);
  assert.equal(h.tree.root.findByType('a').props.target, '_blank'); await h.submit(); assert.equal(h.writes.length, 0);
});

test('changing branches keeps entered values and prevents stock or prices from going to another branch', async t => {
  const h = await harness(t); await h.fill(); await h.change('Stock inicial del nuevo producto', '3'); await h.switchBranch(true);
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props.value, '3');
  assert.ok(text(h.tree.root).includes('Vuelve a esa sucursal')); assert.equal(h.button('Crear producto').props.disabled, true);
  await h.submit(); assert.equal(h.writes.length, 0); await h.switchBranch(false); await h.submit();
  assert.equal(h.writes[0].branchId, 'sausal');
});

test('lot-controlled products require their initial balance to be loaded through the lot-aware stock flow', async t => {
  const h = await harness(t); await h.fill(); await h.change('Control de lotes del nuevo producto', true, true); await h.change('Stock inicial del nuevo producto', '10'); await h.submit();
  assert.equal(h.writes.length, 0); assert.ok(text(h.tree.root).includes('Registra luego el lote'));
  await h.change('Stock inicial del nuevo producto', '0'); await h.submit(); assert.equal(h.writes[0].tracksLot, true); assert.equal(h.writes[0].initialStocks, undefined);
});

test('a separate presentation supports standard sizes and custom packaging without appending it twice', async t => {
  const h = await harness(t); await h.fill();
  await h.change('Nombre y presentación', 'REVIVE XL'); await h.change('Presentación del nuevo producto', '500 ml');
  assert.ok(text(h.tree.root).includes('Se registrará como: REVIVE XL — 500 ml'));
  await h.submit(); assert.equal(h.writes[0].name, 'REVIVE XL — 500 ml'); assert.equal(h.writes[0].presentation, '500 ml');
  const presentations = h.tree.root.findByProps({ ariaLabel: 'Presentación del nuevo producto' });
  assert.ok(presentations.props.options.some(option => option.value === '50 kg'));
});

test('conflicting name and presentation are rejected even when saving a pending product', async t => {
  const h = await harness(t); await h.fill(); await h.change('Presentación del nuevo producto', '500 ml'); await h.submit();
  assert.equal(h.writes.length, 0); assert.equal(h.tree.root.findByProps({ 'aria-label': 'Presentación del nuevo producto' }).props['aria-invalid'], true);
  await h.click('Guardar pendiente'); assert.equal(h.writes.length, 0);
  await h.change('Presentación del nuevo producto', '1000 ml'); await h.submit();
  assert.equal(h.writes[0].name, 'Producto nuevo — 1 L'); assert.equal(h.writes[0].presentation, '1000 ml');
});

test('creation dictation reviews a name before filling the form and preserves the price and initial stock', async t => {
  const h = await harness(t); await h.fill(); await h.change('Stock inicial del nuevo producto', '3');
  await h.click('Dictar nombre y presentación');
  await h.change('Nombre dictado del nuevo producto', 'Revive XL de un litro, precio 100');
  assert.equal(h.writes.length, 0); assert.equal(h.button('Crear producto').props.disabled, true);
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'Producto nuevo — 1 L');
  await h.click('Usar nombre revisado');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'Revive XL de un litro');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Presentación del nuevo producto' }).props.value, '1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio principal del nuevo producto' }).props.value, '55');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props.value, '3');
  assert.equal(h.writes.length, 0); await h.submit(); assert.equal(h.writes.length, 1);
});

test('custom presentations are accepted and equivalent names cannot create a duplicate size', async t => {
  const h = await harness(t); await h.fill(); await h.change('Nombre y presentación', 'Nutrifol'); await h.change('Presentación del nuevo producto', 'Sobre de 750 g');
  await h.submit(); assert.equal(h.writes[0].name, 'Nutrifol — Sobre de 750 g'); assert.equal(h.writes[0].presentation, 'Sobre de 750 g');
  h.state.existing = [{ id: 'existing', name: 'REVIVE XL x 1000 ml', isActive: true }];
  await h.change('Nombre y presentación', 'REVIVE XL'); await h.change('Presentación del nuevo producto', '1 L');
  assert.equal(h.button('Crear producto').props.disabled, true);
});

test('a spoken size finds the existing catalog name even when it uses other spelling or accents', async t => {
  const h = await harness(t);
  h.state.existing = [{ id: 'existing', name: 'REVIVE XL — 1000 ml', isActive: true }];
  await h.change('Nombre y presentación', 'Revive XL de un litro');
  assert.equal(h.button('Crear producto').props.disabled, true);
  h.state.existing = [{ id: 'existing', name: 'SOILT FÚLVICO — 500 g', isActive: true }];
  await h.change('Nombre y presentación', 'Soilt fulvico de quinientos gramos');
  assert.equal(h.button('Crear producto').props.disabled, true);
});

test('a commercial-name correction is proposed before applying it and keeps the dictated size, price and stock', async t => {
  const h = await harness(t); await h.fill(); await h.change('Stock inicial del nuevo producto', '3');
  h.state.existing = [{ id: 'curtine', name: 'CURTINE-V AZUL — 1 KG', isActive: true }];
  await h.click('Dictar nombre y presentación'); await h.change('Nombre dictado del nuevo producto', 'Cortina por litro');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre dictado del nuevo producto' }).props.value, 'Cortina por litro');
  assert.ok(text(h.tree.root).includes('Se conserva la presentación dictada: 1 L'));
  await act(async () => h.tree.root.findByProps({ 'aria-label': 'Usar nombre de CURTINE-V AZUL — 1 KG' }).props.onClick()); await h.settle();
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre dictado del nuevo producto' }).props.value, 'CURTINE-V AZUL — 1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'Producto nuevo — 1 L');
  assert.equal(h.writes.length, 0); await h.click('Usar nombre revisado');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'CURTINE-V AZUL — 1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio principal del nuevo producto' }).props.value, '55');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props.value, '3');
  assert.equal(h.writes.length, 0, 'A proposed correction never creates a product or stock');
});

test('the saved dictionary corrects a commercial name absent from Agromax without importing source sizes or creating a record', async t => {
  const h = await harness(t); await h.fill(); await h.change('Stock inicial del nuevo producto', '3');
  await h.click('Dictar nombre y presentación'); await h.change('Nombre dictado del nuevo producto', 'Cortina por litro');
  assert.ok(text(h.tree.root).includes('737 referencias guardadas'));
  await act(async () => h.tree.root.findByProps({ 'aria-label': 'Usar nombre de Curtine x Kg' }).props.onClick()); await h.settle();
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre dictado del nuevo producto' }).props.value, 'CURTINE — 1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'Producto nuevo — 1 L');
  assert.deepEqual(h.writes, []);
  await h.click('Usar nombre revisado');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Nombre y presentación' }).props.value, 'CURTINE — 1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Presentación del nuevo producto' }).props.value, '1 L');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Precio principal del nuevo producto' }).props.value, '55');
  assert.equal(h.tree.root.findByProps({ 'aria-label': 'Stock inicial del nuevo producto' }).props.value, '3');
  assert.deepEqual(h.writes, [], 'Name review must not create the external product or initial stock');
});


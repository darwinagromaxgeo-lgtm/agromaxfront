import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import path from 'node:path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
const demoledor = { id: 'demoledor', name: 'DEMOLEDOR 280 SL — 1 L', unit: 'Unidad' };

function loader(api) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = new Module(file);
    cache.set(file, mod);
    mod.filename = file;
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    mod.require = spec => {
      if (spec === 'react-router-dom') return { useNavigate: () => () => {}, useParams: () => ({ productId: demoledor.id }) };
      if (spec.endsWith('/shared/services/api')) return { api };
      if (spec.endsWith('/app/providers/AuthProvider')) return { useAuth: () => ({ user: { role: 'ADMIN' }, selectedBranch: null }) };
      if (!spec.startsWith('.')) return require(spec);
      const target = path.resolve(path.dirname(file), spec);
      return load([target + '.ts', target + '.tsx'].find(existsSync));
    };
    const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
    mod._compile(ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions }).outputText, file);
    return mod.exports;
  }
  return name => load(path.resolve('src/modules/kardex/pages', name + '.tsx'))[name];
}

async function mount(t, name) {
  const requests = [];
  const firstPage = Array.from({ length: 200 }, (_, i) => ({ id: String(i), name: 'Abono ' + i }));
  const wrap = data => ({ data: { data } });
  const Page = loader({ get: async (url, { params } = {}) => {
    requests.push({ url, params });
    if (url === '/companies') return wrap([]);
    if (url === '/products') return wrap({ data: params.page === 2 ? [demoledor] : firstPage, total: 201 });
    if (url === '/stock-movements') return wrap({ data: [], total: params.productId ? 0 : 55 });
    throw Error('Unexpected request ' + url);
  } })(name);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(QueryClientProvider, { client }, React.createElement(Page))); });
  t.after(() => { act(() => tree.unmount()); client.clear(); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  return { root: tree.root, requests };
}

test('Kardex searches beyond the first 200 products, filters by ID and clears the selection', async t => {
  const { root, requests } = await mount(t, 'KardexPage');
  assert.deepEqual(requests.filter(r => r.url === '/products').map(r => r.params.page), [1, 2]);
  const input = () => root.findByProps({ id: 'kardex-product' });
  const type = value => act(() => input().props.onChange({ target: { value } }));
  const options = () => root.findAllByType('button').filter(b => b.props.children === demoledor.name);
  const movements = () => requests.filter(r => r.url === '/stock-movements').at(-1).params;
  const pagination = root.findByProps({ type: 'text' });
  act(() => pagination.props.onChange({ target: { value: '2' } }));
  act(() => pagination.props.onBlur());
  assert.equal(movements().page, 2);
  type('desconocido');
  assert.equal(root.findByProps({ role: 'status' }).props.children, 'Sin productos coincidentes');
  type('  DEMOLEDOR 280sl 1L ');
  assert.equal(options().length, 1);
  act(() => options()[0].props.onClick());
  assert.equal(movements().productId, demoledor.id);
  assert.equal(movements().page, 1);
  assert.equal(input().props.value, demoledor.name);
  type('');
  assert.equal(input().props.value, '');
  type('demoledor');
  act(() => input().props.onKeyDown({ key: 'Enter' }));
  assert.equal(input().props.value, demoledor.name);
});

test('a direct Kardex link resolves the product title from the paginated catalog', async t => {
  const { root, requests } = await mount(t, 'KardexProductDetailPage');
  assert.ok(root.findByType('h1').children.includes(demoledor.name));
  assert.ok(requests.some(r => r.url === '/stock-movements' && r.params.productId === demoledor.id));
  assert.ok(!requests.some(r => r.url.startsWith('/products/')));
});

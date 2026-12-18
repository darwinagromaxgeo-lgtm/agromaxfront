import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { Module, createRequire } from 'node:module';
import path from 'node:path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';
import { loadTs } from './helpers/loadTs.mjs';

const require = createRequire(import.meta.url);
const { voucherExportRows, saleFiscalDocuments, billingBlocksCancellation } = loadTs(fileURLToPath(new URL('../src/modules/sales/utils/saleBilling.ts', import.meta.url)));
const sale = { id: 'sale', voucherType: 'BOLETA', date: '2026-11-17T15:00:00Z', total: 2, isCredit: false, payments: [], clientId: 'client', items: [{ productId: 'product', companyId: 'company', quantity: 2, unitPrice: 1, subtotal: 2, productName: 'Producto histórico', taxType: 'GRAVADO', taxRate: .18 }] };
const document = { id: 'cpe', saleId: 'sale', documentType: 'BOLETA', taxType: 'GRAVADO', status: 'ACCEPTED', series: 'BAG1', number: 2, total: 1, taxableAmount: .85, taxAmount: .15, exemptAmount: 0, unaffectedAmount: 0, issuer: { name: 'Emisor histórico' }, receiver: { name: 'Receptor histórico', documentNumber: '12345678' }, items: [{ description: 'Producto histórico', quantity: 1 }], sunatDescription: 'Aceptado con CDR 0' };
const context = { clients: new Map([['client', { name: 'Nombre editado después' }]]), companies: new Map([['company', { name: 'Empresa editada' }]]), products: new Map([['product', { name: 'Producto editado' }]]) };

test('sales export keeps each actual fiscal number, recipient and tax group without doubling sale totals', () => {
  const exempt = { ...document, id: 'cpe-exempt', number: 3, taxType: 'EXONERADO', taxableAmount: 0, taxAmount: 0, exemptAmount: 1 };
  const rows = voucherExportRows([sale], [document, exempt], context);
  assert.equal(rows.length, 2); assert.deepEqual(rows.map(row => row.Correlativo), [2, 3]);
  assert.ok(rows.every(row => row.Serie === 'BAG1' && row.Cliente === 'Receptor histórico' && row.Empresa === 'Emisor histórico'));
  assert.equal(rows.reduce((sum, row) => sum + row.Total, 0), sale.total);
  assert.equal(rows[0]['Estado SUNAT'], 'Aceptado por SUNAT');
  assert.equal(rows[1]['Valor Venta'], 1); assert.equal(rows[1].IGV, 0);
  assert.ok(!JSON.stringify(rows).includes('editado'));
});

test('unissued or uncertain sales never acquire an accepted status or invented fiscal number', () => {
  const [unissued] = voucherExportRows([sale], [], context);
  assert.equal(unissued.Serie, ''); assert.equal(unissued.Correlativo, ''); assert.equal(unissued['Estado SUNAT'], 'Sin emitir');
  const [uncertain] = voucherExportRows([sale], [{ ...document, status: 'UNKNOWN' }], context);
  assert.equal(uncertain['Estado SUNAT'], 'Por verificar'); assert.equal(uncertain.Correlativo, 2);
  const [draft] = voucherExportRows([sale], [{ ...document, status: 'DRAFT', series: undefined, number: undefined }], context);
  assert.equal(draft['Estado SUNAT'], 'Borrador · sin emitir'); assert.equal(draft.Correlativo, '');
});

test('cancelled receipts remain in history and do not double the replacement amount in exports',()=>{
  const cancelled={...document,cancelledByCreditNoteId:'credit-note',cancelledAt:'2026-11-19T18:00:00Z'};
  const replacement={...document,id:'replacement',number:3,replacesDocumentId:document.id};
  const rows=voucherExportRows([sale],[cancelled,replacement],context);
  assert.equal(rows.length,2);assert.equal(rows[0]['Estado SUNAT'],'Anulado por nota de crédito');assert.equal(rows[0].Total,0);assert.equal(rows[0]['Importe anulado'],document.total);
  assert.equal(rows[1].Total,document.total);assert.equal(rows.reduce((sum,row)=>sum+row.Total,0),document.total);
  assert.equal(billingBlocksCancellation([cancelled]),false,'An accepted full cancellation allows cancelling the remaining legacy sale');
});

test('fiscal associations stay scoped to their sale and block operational cancellation only for submitted states', () => {
  const documents = [document, { ...document, id: 'foreign', saleId: 'other' }, { ...document, id: 'discarded', status: 'DISCARDED' }];
  assert.deepEqual(saleFiscalDocuments(documents, 'sale').map(item => item.id), ['cpe']);
  for (const status of ['SENDING', 'PENDING', 'ACCEPTED', 'UNKNOWN']) assert.equal(billingBlocksCancellation([{ ...document, status }]), true);
  assert.equal(billingBlocksCancellation([{ ...document, status: 'DRAFT' }]), false);
});

test('sales billing lookup batches IDs, paginates and reuses the existing authenticated API boundary', async () => {
  const filename = fileURLToPath(new URL('../src/modules/billing/services/billingService.ts', import.meta.url));
  const calls = [];
  const loaded = new Module(filename); loaded.filename = filename;
  loaded.require = specifier => {
    assert.equal(specifier, '../../../shared/services/api');
    return { api: { get: async (route, { params }) => {
      assert.equal(route, '/billing/documents'); calls.push(params);
      const firstBatch = params.saleIds.split(',').length === 50;
      const docs = firstBatch ? params.page === 1 ? Array.from({ length: 100 }, (_, i) => ({ id: String(i) })) : [{ id: '100' }] : [{ id: '101' }];
      return { data: { data: { data: docs, total: firstBatch ? 101 : 1 } } };
    } } };
  };
  loaded._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  const ids = Array.from({ length: 51 }, (_, i) => String(i + 1).padStart(24, '0'));
  const result = await loaded.exports.billingService.forSales([...ids, ids[0]]);
  assert.equal(result.length, 102); assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(call => call.page), [1, 2, 1]);
  assert.equal(calls[2].saleIds, ids[50]);
});

async function mountSalesDialog(t, componentName, props, { billingService, creditNoteService }) {
  const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
  const { MemoryRouter } = require('react-router-dom');
  const base = fileURLToPath(new URL('../src/', import.meta.url));
  const cache = new Map();
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename).exports;
    const loaded = new Module(filename); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename)); cache.set(filename, loaded);
    const original = loaded.require.bind(loaded);
    loaded.require = specifier => {
      if (!specifier.startsWith('.')) return original(specifier);
      const target = path.resolve(path.dirname(filename), specifier);
      if (target === path.join(base, 'app/providers/AuthProvider')) return { useAuth: () => ({ user: { role: 'ADMIN' }, selectedBranch: { id: 'branch' } }) };
      if (target.endsWith('/billingService')) return { billingService };
      if (target.endsWith('/creditNoteService')) return { creditNoteService };
      if (target.endsWith('/lookupService')) return { lookupService: {} };
      const file = [target + '.ts', target + '.tsx'].find(existsSync);
      return file ? load(file) : original(specifier);
    };
    loaded._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText, filename);
    return loaded.exports;
  };
  const SalesDialog = load(path.join(base, 'modules/sales/components', componentName + '.tsx'))[componentName];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(MemoryRouter, {}, React.createElement(QueryClientProvider, { client },
    React.createElement(SalesDialog, { ...props, onClose() {}, onPreview() {} }),
  ))); });
  const settle = async () => { for (let index = 0; index < 5; index++) await act(async () => new Promise(resolve => setTimeout(resolve, 5))); };
  await settle();
  t.after(() => { act(() => tree.unmount()); client.clear(); });
  const button = label => tree.root.findAllByType('button').find(node => React.Children.toArray(node.props.children).includes(label));
  return { tree, button, settle };
}

async function mountBoleta(t, { resumeDraft = false, groups, timeoutOnce = false } = {}) {
  const note = { ...sale, voucherType: 'NONE', branchId: 'branch', noteSeries: 'NV01', noteNumber: 10 };
  const customer = { name: 'Cliente de prueba', documentType: 'DNI', documentNumber: '12345678' };
  const draft = {
    ...document, status: 'DRAFT', series: undefined, number: undefined, total: note.total, companyId: 'company', branchId: 'branch',
    receiver: customer, issuer: { name: 'Emisor de prueba', documentNumber: '20600000001' }, paymentCondition: 'CONTADO', receiverRevision: 0,
  };
  const billingGroup = { companyId: 'company', companyName: draft.issuer.name, total: note.total, taxType: 'GRAVADO' };
  const writes = [];
  let saved = resumeDraft ? [{ ...draft, receiverRevision: 4 }] : [];
  const billingService = {
    status: async () => ({ ready: true, environment: 'beta', supportedDocumentTypes: ['BOLETA'], series: { BOLETA: 'B001' }, issuerRuc: draft.issuer.documentNumber }),
    groups: async () => groups ?? [billingGroup],
    forSales: async () => saved,
    saleReceiver: async () => customer,
    preview: async input => ({ ...draft, receiver: input.receiver }),
    create: async input => {
      writes.push(['create', input]);
      const created = { ...draft, receiver: input.receiver };
      saved = [created];
      return created;
    },
    issue: async input => {
      writes.push(['issue', input]);
      saved = [{ ...saved[0], status: 'PENDING', series: 'B001', number: 5 }];
      if (timeoutOnce) throw new Error('Tiempo de espera agotado');
      return saved[0];
    },
    checkStatus: async id => {
      writes.push(['check', id]);
      saved = [{ ...saved[0], status: 'ACCEPTED' }];
      return saved[0];
    },
  };
  const ui = await mountSalesDialog(t, 'SaleBoletaModal', { sale: note, branchId: 'branch' }, { billingService });
  return { ...ui, writes, customer };
}

test('a single confirmation from a sales note creates and sends its boleta with the existing recipient', async t => {
  const { tree, button, writes, settle, customer } = await mountBoleta(t);
  assert.deepEqual(writes, []);
  assert.equal(tree.root.findByProps({ placeholder: 'Nombre del receptor' }).props.value, customer.name);
  const confirm = button('Confirmar y emitir boleta');
  assert.equal(confirm.props.disabled, false);
  await act(async () => { confirm.props.onClick(); confirm.props.onClick(); });
  await settle();
  assert.deepEqual(writes, [
    ['create', { saleId: sale.id, companyId: 'company', taxType: 'GRAVADO', documentType: 'BOLETA', receiver: { ...customer, address: undefined, email: undefined }, legacyTaxConfirmed: false }],
    ['issue', { id: 'cpe', receiverRevision: 0 }],
  ]);
  assert.ok(button('Consultar estado SUNAT'));
});

test('an uncertain response offers status lookup without sending another boleta', async t => {
  const { button, writes, settle } = await mountBoleta(t, { timeoutOnce: true });
  await act(async () => button('Confirmar y emitir boleta').props.onClick());
  await settle();
  assert.equal(button('Confirmar y emitir boleta'), undefined);
  await act(async () => button('Consultar estado SUNAT').props.onClick());
  await settle();
  assert.deepEqual(writes.map(([action]) => action), ['create', 'issue', 'check']);
});

test('an existing boleta draft is submitted with its reviewed receiver revision', async t => {
  const { button, writes, settle } = await mountBoleta(t, { resumeDraft: true });
  await act(async () => button('Confirmar y emitir boleta').props.onClick());
  await settle();
  assert.deepEqual(writes, [['issue', { id: 'cpe', receiverRevision: 4 }]]);
});

test('sales spanning multiple tax groups go to their billing detail without creating a document', async t => {
  const groups = [
    { companyId: 'company', taxType: 'GRAVADO', total: 1 },
    { companyId: 'company', taxType: 'EXONERADO', total: 1 },
  ];
  const { tree, button, writes } = await mountBoleta(t, { groups });
  assert.equal(button('Confirmar y emitir boleta'), undefined);
  assert.equal(tree.root.findByType('a').props.href, '/billing?saleId=sale');
  assert.deepEqual(writes, []);
});

async function mountCreditNote(t, withSaleCancellationDraft = false) {
  const original = {
    ...document, branchId: 'branch', companyId: 'company', environment: 'beta',
    issuer: { ...document.issuer, documentNumber: '20600000001' },
  };
  const draft = {
    ...original, id: 'credit-note', documentType: 'NOTA_CREDITO', status: 'DRAFT', series: undefined,
    originalDocumentId: original.id, originalDocumentType: original.documentType, reasonCode: '01',
  };
  let note = withSaleCancellationDraft ? { ...draft, cancelSaleOnAcceptance: true } : undefined;
  const writes = [];
  const billingService = { status: async () => ({
    ready: true, environment: 'beta', issuerRuc: original.issuer.documentNumber,
    creditNotes: { ready: true, cancellationReady: true, series: { BOLETA: 'BC01' } },
  }) };
  const creditNoteService = {
    availability: async () => ({ original, items: [{ creditedQuantity: 0 }], notes: note ? [note] : [] }),
    create: async data => {
      writes.push(['create', data]);
      note = { ...draft, cancelSaleOnAcceptance: data.cancelSaleOnAcceptance, reasonDescription: data.reason };
      return note;
    },
    issue: async id => {
      writes.push(['issue', id]);
      note = { ...note, status: 'PENDING', series: 'BC01', number: 2 };
      throw new Error('Tiempo de espera agotado');
    },
    check: async id => {
      writes.push(['check', id]);
      note = { ...note, status: 'ACCEPTED' };
      return note;
    },
  };
  const ui = await mountSalesDialog(t, 'SaleCreditNoteModal', { original }, { billingService, creditNoteService });
  return { ...ui, writes };
}

test('one confirmation issues a credit note for the voucher only and recovers a pending result', async t => {
  const { tree, button, writes, settle } = await mountCreditNote(t);
  assert.deepEqual(writes, []);
  assert.equal(button('Confirmar y emitir nota de crédito').props.disabled, true);
  await act(async () => tree.root.findByType('textarea').props.onChange({ target: { value: ' El cliente pidió corregir los datos ' } }));
  const confirm = button('Confirmar y emitir nota de crédito');
  assert.equal(confirm.props.disabled, false);
  await act(async () => { confirm.props.onClick(); confirm.props.onClick(); });
  await settle();
  assert.deepEqual(writes.map(([action]) => action), ['create', 'issue']);
  const { requestId, ...input } = writes[0][1];
  assert.match(requestId, /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/);
  assert.deepEqual(input, {
    originalDocumentId: document.id, returnType: 'CANCEL', cancelSaleOnAcceptance: false, reason: 'El cliente pidió corregir los datos',
  });
  assert.equal(button('Confirmar y emitir nota de crédito'), undefined);
  await act(async () => button('Consultar estado').props.onClick());
  await settle();
  assert.deepEqual(writes[2], ['check', 'credit-note']);
  assert.ok(button('Ver nota de crédito'));
});

test('a draft that reverses the sale cannot be submitted using the document-only shortcut', async t => {
  const { tree, button, writes } = await mountCreditNote(t, true);
  assert.equal(button('Confirmar y emitir nota de crédito'), undefined);
  assert.equal(tree.root.findByType('a').props.href, `/billing?documentId=${document.id}`);
  assert.deepEqual(writes, []);
});

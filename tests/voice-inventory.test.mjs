import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire, Module } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url), base = fileURLToPath(new URL('../', import.meta.url));
function loader(overrides = {}) {
  const cache = new Map();
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = new Module(filename); module.filename = filename; module.paths = Module._nodeModulePaths(path.dirname(filename)); cache.set(filename, module);
    const original = module.require.bind(module);
    module.require = name => {
      if (name in overrides) return overrides[name];
      if (name.startsWith('.')) {
        const target = path.resolve(path.dirname(filename), name);
        const dependency = [target + '.ts', target + '.tsx'].find(existsSync);
        if (dependency) return load(dependency);
      }
      return original(name);
    };
    module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
    return module.exports;
  };
  return relative => load(path.join(base, 'src', relative));
}
const load = loader(), presentation = load('shared/utils/productPresentation.ts');
const { spokenQuantity, parseInventorySpeech, matchInventoryProduct, suggestedInventoryProduct } = load('modules/stock/utils/voiceInventory.ts');
const product = (id, name, extra = {}) => ({ id, name, unit: 'Unidad', isActive: true, ...extra });
const products = [product('plain', 'REVIVE — 1 L'), product('small', 'REVIVE XL — 500 ml'), product('large', 'REVIVE XL — 1 L'), product('inactive', 'REVIVE XL — 1 L', { isActive: false }), product('archived', 'REVIVE XL — 1 L', { catalogImport: { deduplication: { inventoryConsolidated: true } } })];

test('presentations normalize sizes without confusing concentrations, packs or XL', () => {
  const extract = value => presentation.extractPresentation(value)?.key;
  assert.equal(extract('medio litro'), 'volume:500'); assert.equal(extract('0,5 L'), extract('500 ml'));
  assert.equal(extract('quinientos mililitros'), 'volume:500'); assert.equal(extract('doscientos cincuenta gramos'), 'mass:250');
  assert.equal(extract('cincuenta kilos'), 'mass:50000'); assert.notEqual(extract('1 L'), extract('1 kg'));
  assert.equal(extract('Ingrediente 500 g/L — 1 L'), 'volume:1000'); assert.equal(extract('Ingrediente 500 g/L'), undefined);
  assert.notEqual(extract('Caja de 12 x 250 ml'), extract('250 ml'));
  assert.equal(presentation.productNameWithPresentation('Revive — 1 L', '1000 ml'), 'Revive — 1 L');
  assert.equal(presentation.productNameWithPresentation('Revive XL', '500 ml'), 'Revive XL — 500 ml');
  assert.equal(presentation.productPresentation(product('p', 'Revive — 1 L', { catalogImport: { presentation: '500 ml' } })).key, 'volume:1000', 'Visible names take precedence over legacy import metadata');
});

test('natural singular units find the same Curtine presentation in both creation and inventory', () => {
  const catalog = [product('curtine-l', 'CURTINE — 1 L'), product('curtine-ml', 'CURTINE — 500 ml'), product('curtine-kg', 'CURTINE — 1 kg')];
  const { duplicateProductName, duplicateProductSearch } = load('modules/products/utils/newProduct.ts');
  for (const name of ['Curtine de litro', 'Curtine por litro', 'Curtine litro', 'Curtine x litro', 'Curtine de un litro', 'Curtine por un litro', 'Curtine 1 litro', 'Curtine lt', 'Curtine xlt', 'Curtine x l', 'Curtine litro stock diez']) {
    const line = parseInventorySpeech(name)[0];
    assert.equal(presentation.extractPresentation(line.query)?.key, 'volume:1000', name);
    assert.equal(presentation.productBaseName(line.query), 'curtine', name);
    assert.equal(suggestedInventoryProduct(matchInventoryProduct(line.query, catalog)), 'curtine-l', name);
    assert.ok(duplicateProductName(line.query, catalog[0]), name);
    assert.ok(new RegExp(duplicateProductSearch(line.query), 'i').test(catalog[0].name), name);
  }
});

test('expanded spoken sizes normalize mass, volume, decimals and fractions without converting stock', () => {
  const examples = [
    ['Producto kilo', 'mass:1000'], ['Producto por kilogramo', 'mass:1000'], ['Producto x kg', 'mass:1000'],
    ['Producto gramo', 'mass:1'], ['Producto mililitro', 'volume:1'],
    ['Producto medio litro', 'volume:500'], ['Producto medio de litro', 'volume:500'],
    ['Producto cuarto de litro', 'volume:250'], ['Producto un cuarto de kilo', 'mass:250'],
    ['Producto tres cuartos de litro', 'volume:750'], ['Producto 1/2 kilo', 'mass:500'],
    ['Producto un litro y medio', 'volume:1500'], ['Producto dos kilos y medio', 'mass:2500'],
    ['Producto tres punto ocho litros', 'volume:3800'], ['Producto setecientos cincuenta ml', 'volume:750'],
    ['Producto doscientos cincuenta gramos', 'mass:250'], ['Producto cien cc', 'volume:100'],
    ['Producto 100 cm³', 'volume:100'], ['Producto doscientos centímetros cúbicos', 'volume:200'],
    ['Producto veinticinco kilogramos', 'mass:25000'], ['Producto una tonelada', 'mass:1000000'],
    ['Producto 1000 mg', 'mass:1'], ['Manguera dos metros', 'length:2000'],
    ['Producto 1lt', 'volume:1000'], ['Producto 1lts', 'volume:1000'], ['Producto 100gr', 'mass:100'],
    ['Producto 25kgs', 'mass:25000'], ['Producto 1/2L', 'volume:500'], ['Producto 1/4kg', 'mass:250'],
  ];
  for (const [query, expected] of examples) {
    assert.equal(presentation.extractPresentation(query)?.key, expected, query);
    const line = parseInventorySpeech(`${query}, stock tres botellas`)[0];
    assert.equal(line.quantity, '3', query);
  }
  assert.equal(presentation.extractPresentation('Curtine litros'), null, 'A plural with no size stays unresolved');
  for (const [query, expected] of [['stock tres unidades', '3'], ['stock una unidad', '1'], ['stock dos bidones', '2'], ['stock un bidón', '1'], ['stock dos pares', '2'], ['stock un par', '1']]) assert.equal(parseInventorySpeech(`Curtine litro, ${query}`)[0].quantity, expected, query);
});

test('expanded units preserve XL, model letters, concentrations, gallon capacities and pack counts', () => {
  for (const query of ['Ingrediente 500 gramos por litro', 'Ingrediente 500 gramos por un litro', 'Ingrediente 500 g/1 L']) assert.equal(presentation.extractPresentation(query), null, query);
  assert.equal(presentation.extractPresentation('Ingrediente 500 gramos por litro — 1 L')?.key, 'volume:1000');
  assert.equal(presentation.productBaseName('REVIVE equis l de litro'), 'revive xl');
  assert.equal(presentation.extractPresentation('REVIVE XL'), null);
  assert.equal(presentation.productBaseName('ERGOfix M Plus A — 1 L'), 'ergofix m plus a');
  assert.equal(presentation.productBaseName('Ergofix M por litro'), 'ergofix m');
  assert.equal(presentation.extractPresentation('Ergofix M por litro')?.key, 'volume:1000');
  assert.equal(presentation.productBaseName('ALEXIN K litro'), 'alexin k');
  assert.equal(presentation.extractPresentation('Producto por galón')?.key, 'gallon:1');
  assert.notEqual(presentation.extractPresentation('1 galón')?.key, presentation.extractPresentation('3.8 L')?.key);
  assert.equal(presentation.extractPresentation('Curtine caja de doce unidades')?.key, 'pack:12');
  assert.equal(presentation.productBaseName('Curtine caja de doce unidades'), 'curtine');
  assert.equal(presentation.extractPresentation('Curtine caja de doce x 250 ml')?.key, 'pack:12|volume:250');
  assert.notEqual(presentation.extractPresentation('Caja de 12 x 250 ml')?.key, presentation.extractPresentation('250 ml')?.key);
  for (const unit of ['Frasco', 'Bidón', 'Sobre', 'Balde', 'Docena', 'Rollo']) assert.ok(presentation.extractPresentation(unit), unit);
});

test('quantities use explicit counts and never take a size, product number or price as stock', () => {
  const examples = [['cero', 0], ['diez', 10], ['treinta y dos', 32], ['ciento veinticinco', 125], ['mil doscientos', 1200], ['dos coma cinco', 2.5], ['cero coma cero cinco', .05], ['0.125', .125]];
  for (const [value, expected] of examples) assert.equal(spokenQuantity(value), expected, value);
  for (const value of ['menos uno', '-1', '1.000', '1,500', 'diez veinte', 'dos coma', '1000000000001', '']) assert.equal(spokenQuantity(value), null, value);
  const [line] = parseInventorySpeech('Revive XL de un litro, stock diez'); assert.equal(line.quantity, '10'); assert.equal(presentation.extractPresentation(line.query).key, 'volume:1000');
  assert.equal(parseInventorySpeech('HP 102 — 1 L')[0].quantity, '');
  const seed = parseInventorySpeech('Semilla de arroz HP 102 El Valor, stock diez')[0];
  assert.equal(seed.quantity, '10'); assert.match(seed.query, /el valor/);
  assert.equal(parseInventorySpeech('Biofer — 500 g, precio 120')[0].quantity, '');
  assert.equal(parseInventorySpeech('Revive 1 L, stock:0')[0].quantity, '0');
  assert.equal(parseInventorySpeech('Tengo cinco frascos de Revive XL de un litro')[0].quantity, '5');
  assert.equal(parseInventorySpeech('Revive XL de un litro\nstock diez')[0].quantity, '10');
  assert.equal(parseInventorySpeech('Revive, stock diez; Biofer, stock tres').length, 2);
});

test('matching separates all Revive presentations, requests a choice for ambiguity and honors confirmed aliases', () => {
  let matches = matchInventoryProduct('revive equis ele de un litro', products);
  assert.equal(matches[0].product.id, 'large'); assert.equal(suggestedInventoryProduct(matches), 'large');
  matches = matchInventoryProduct('Revive XL quinientos mililitros', products); assert.equal(matches[0].product.id, 'small');
  assert.deepEqual(matches.map(match => match.product.id), ['small']);
  assert.equal(suggestedInventoryProduct(matchInventoryProduct('Revive XL', products)), '');
  assert.ok(!matchInventoryProduct('revive', products).some(match => ['inactive', 'archived'].includes(match.product.id)));
  for (const [name, stored] of [['Hidrasol 1 L', 'HYDRASOL DETERGENTE — 1 L'], ['Trionutri 1 L', 'TRIHONUTRI — 1 L'], ['Enzipron 1 L', 'ENZIPROM — 1 L']]) assert.equal(suggestedInventoryProduct(matchInventoryProduct(name, [product('alias', stored)])), 'alias');
  assert.equal(suggestedInventoryProduct(matchInventoryProduct('Propisil 1 kg', [product('uncertain', 'PROSPISIL — 1 kg')])), '', 'Unconfirmed names may be offered for review but never silently aliased');
});

test('commercial names misheard as common words are review candidates and cannot bypass size checks', () => {
  const catalog = [product('curtine', 'CURTINE-V AZUL — 1 KG'), product('cortador', 'CORTADOR — 1 L')];
  const matches = matchInventoryProduct('Cortina kilo', catalog);
  assert.equal(matches[0].product.id, 'curtine');
  assert.equal(suggestedInventoryProduct(matches), '', 'A phonetic match always requires explicit product selection');
  assert.ok(!matchInventoryProduct('Cortina litro', catalog).some(match => match.product.id === 'curtine'));
  assert.equal(presentation.productBaseName('Cortina'), 'cortina', 'Do not install a global Cortina -> Curtine rewrite');
  const { productSpeechVocabulary } = load('shared/utils/spokenProduct.ts');
  const vocabulary = productSpeechVocabulary([...catalog, product('inactive', 'MARCA OCULTA', { isActive: false }), product('merged', 'MARCA CONSOLIDADA', { catalogImport: { deduplication: { inventoryConsolidated: true } } })], 'Marca nueva');
  assert.ok(vocabulary.includes('curtine')); assert.ok(vocabulary.includes('curtine v azul')); assert.ok(vocabulary.includes('Marca nueva'));
  assert.ok(!vocabulary.some(phrase => /oculta|consolidada/i.test(phrase)));
});

test('the saved commercial dictionary provides name suggestions and speech vocabulary without creating inventory products', () => {
  const { commercialProductDictionary } = load('shared/data/commercialProductDictionary.ts');
  const { commercialDictionaryInfo, matchCommercialNames, productSpeechVocabulary } = load('shared/utils/spokenProduct.ts');
  assert.equal(commercialDictionaryInfo.count, 737);
  assert.equal(commercialDictionaryInfo.url, 'https://inquival-agrosystem-v.netlify.app/lista-productos');
  assert.ok(commercialProductDictionary.entries.every(entry => Object.keys(entry).sort().join(',') === 'name,unit'));
  const candidates = matchCommercialNames('Cortina por litro', []);
  const curtine = candidates.find(match => match.name === 'CURTINE');
  assert.ok(curtine); assert.equal(curtine.source, 'dictionary'); assert.equal(curtine.label, 'Curtine x Kg');
  assert.ok(!('product' in curtine) && !('id' in curtine), 'A reference is never a stock-count target');
  assert.ok(matchCommercialNames('Curtene kilo', []).some(match => match.name === 'CURTINE'));
  assert.ok(productSpeechVocabulary([]).includes('curtine'), 'The saved names do not require the external store or Agromax API');
  assert.deepEqual(matchInventoryProduct('Curtine por litro', []), [], 'Dictionary entries cannot become inventory candidates');
  assert.deepEqual(matchCommercialNames('a', []), []);
});

test('Agromax entries take precedence over the same commercial name and dictionary variants stay distinct', () => {
  const { matchCommercialNames } = load('shared/utils/spokenProduct.ts');
  const catalog = [product('local', 'CURTINE — 1 KG'), product('inactive', 'CURTINE — 1 KG', { isActive: false })];
  const candidates = matchCommercialNames('Cortina kilo', catalog);
  const same = candidates.filter(match => presentation.productBaseName(match.name) === 'curtine');
  assert.equal(same.length, 1); assert.equal(same[0].source, 'catalog'); assert.equal(same[0].label, 'CURTINE — 1 KG');
  assert.ok(matchCommercialNames('Revive XL', products).every(match => presentation.productBaseName(match.name).split(' ').includes('xl')));
  assert.ok(!matchCommercialNames('Marca consolidada', [product('merged', 'MARCA CONSOLIDADA', { catalogImport: { deduplication: { inventoryConsolidated: true } } })]).some(match => match.source === 'catalog'));
});

test('the browser microphone emits final text once, reports errors, and aborts on unmount', t => {
  const previousWindow = globalThis.window, instances = [], heard = [];
  class Recognition {
    constructor() { instances.push(this); }
    start() { this.onstart?.(); }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
  }
  globalThis.window = { webkitSpeechRecognition: Recognition, isSecureContext: true };
  let speech, tree;
  const { useInventorySpeech } = loader()('modules/stock/hooks/useInventorySpeech.ts');
  function Host() { speech = useInventorySpeech(text => heard.push(text)); return null; }
  t.after(() => { act(() => tree?.unmount()); if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; });
  act(() => { tree = TestRenderer.create(React.createElement(Host)); });
  act(() => speech.start()); act(() => speech.start());
  assert.equal(instances.length, 1); const recognition = instances[0]; assert.equal(recognition.lang, 'es-PE'); assert.equal(recognition.interimResults, true);
  const event = final => ({ resultIndex: 0, results: [{ isFinal: final, 0: { transcript: 'Revive XL stock diez' } }] });
  act(() => recognition.onresult(event(false))); assert.deepEqual(heard, []); assert.ok(speech.interim);
  act(() => recognition.onresult(event(true))); act(() => recognition.onresult(event(true))); assert.deepEqual(heard, ['Revive XL stock diez']);
  act(() => speech.stop()); assert.equal(recognition.stopped, true);
  act(() => recognition.onend()); assert.equal(speech.active, false);
  act(() => speech.start()); act(() => instances[1].onerror({ error: 'not-allowed' })); assert.match(speech.error, /Permite/); assert.equal(speech.active, false);
  act(() => speech.start()); act(() => tree.unmount()); tree = null;
  assert.equal(instances[2].aborted, true); assert.equal(instances[2].onresult, null);
});

test('catalog phrases help supported recognizers and unsupported engines retry once without losing the raw result', t => {
  const previousWindow = globalThis.window, instances = [], heard = [];
  class Phrase { constructor(phrase, boost) { this.phrase = phrase; this.boost = boost; } }
  class Recognition {
    phrases = [];
    constructor() { instances.push(this); }
    start() { this.started = true; this.onstart?.(); }
    abort() { this.aborted = true; }
    stop() {}
  }
  globalThis.window = { SpeechRecognition: Recognition, SpeechRecognitionPhrase: Phrase, isSecureContext: true };
  const { useSpeechDictation } = loader()('shared/hooks/useSpeechDictation.ts');
  let speech, tree;
  function Host() { speech = useSpeechDictation(text => heard.push(text), ['curtine', 'curtine v azul']); return null; }
  t.after(() => { act(() => tree?.unmount()); if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; });
  act(() => { tree = TestRenderer.create(React.createElement(Host)); }); act(() => speech.start());
  assert.deepEqual(instances[0].phrases.map(item => [item.phrase, item.boost]), [['curtine', 3], ['curtine v azul', 3]]);
  act(() => instances[0].onerror({ error: 'phrases-not-supported' }));
  assert.equal(instances.length, 2); assert.equal(instances[0].aborted, true); assert.equal(instances[1].started, true);
  assert.deepEqual(instances[1].phrases, []); assert.equal(speech.active, true);
  act(() => instances[1].onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Cortina kilo stock dos' } }] }));
  assert.deepEqual(heard, ['Cortina kilo stock dos'], 'Keep the exact browser transcript for user review');
  act(() => instances[1].onerror({ error: 'phrases-not-supported' })); assert.equal(instances.length, 2, 'Never enter a retry loop');
});

test('inventory review shows a misheard brand but never silently selects it or changes kilos to liters', t => {
  const { VoiceInventoryPanel } = loader()('modules/stock/components/VoiceInventoryPanel.tsx');
  const catalog = [product('curtine', 'CURTINE-V AZUL — 1 KG')]; const applied = []; let tree;
  act(() => { tree = TestRenderer.create(React.createElement(VoiceInventoryPanel, { products: catalog, existingRows: [], disabled: false, onApply: rows => applied.push(rows), onPendingChange() {} })); });
  t.after(() => act(() => tree.unmount()));
  const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join('');
  const click = label => act(() => tree.root.findAllByType('button').find(node => text(node) === label).props.onClick());
  const change = (label, value) => act(() => tree.root.findByProps({ 'aria-label': label }).props.onChange({ target: { value } }));
  change('Texto del inventario por voz', 'Cortina litro stock dos'); click('Buscar coincidencias');
  assert.match(text(tree.root), /otra presentación: CURTINE-V AZUL/); assert.equal(tree.root.findByProps({ 'aria-label': 'Producto reconocido 1' }).props.value, '');
  change('Texto del inventario por voz', 'Cortina kilo stock dos'); click('Buscar coincidencias');
  assert.equal(tree.root.findByProps({ 'aria-label': 'Producto reconocido 1' }).props.value, '');
  click('Agregar al conteo'); assert.equal(applied.length, 0);
  change('Producto reconocido 1', 'curtine'); act(() => tree.root.findByProps({ 'aria-label': 'Confirmar nombre y presentación 1' }).props.onChange({ target: { checked: true } }));
  click('Agregar al conteo'); assert.deepEqual(applied[0], [{ productId: 'curtine', quantity: '2' }]);
});

test('an inventory dictionary correction preserves the original phrase, size and count and requires a registered product', t => {
  const { VoiceInventoryPanel } = loader()('modules/stock/components/VoiceInventoryPanel.tsx');
  const applied = []; let tree;
  act(() => { tree = TestRenderer.create(React.createElement(VoiceInventoryPanel, { products: [], existingRows: [], disabled: false, onApply: rows => applied.push(rows), onPendingChange() {} })); });
  t.after(() => act(() => tree.unmount()));
  const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join('');
  const click = label => act(() => tree.root.findAllByType('button').find(node => text(node) === label).props.onClick());
  act(() => tree.root.findByProps({ 'aria-label': 'Texto del inventario por voz' }).props.onChange({ target: { value: 'Cortina litro stock dos' } }));
  click('Buscar coincidencias');
  act(() => tree.root.findByProps({ 'aria-label': 'Usar sugerencia Curtine x Kg en frase 1' }).props.onClick());
  assert.equal(tree.root.findByProps({ 'aria-label': 'Nombre para buscar 1' }).props.value, 'CURTINE — 1 L');
  assert.equal(tree.root.findByProps({ 'aria-label': 'Cantidad reconocida 1' }).props.value, '2');
  assert.equal(tree.root.findByProps({ 'aria-label': 'Producto reconocido 1' }).props.value, '');
  assert.equal(tree.root.findByProps({ 'aria-label': 'Confirmar nombre y presentación 1' }).props.disabled, true);
  assert.ok(text(tree.root).includes('Escuchado: Cortina litro stock dos'));
  click('Agregar al conteo'); assert.deepEqual(applied, []);
});

test('the review panel requires identity confirmation, forbids summing repeats and asks before replacing', t => {
  const { VoiceInventoryPanel } = loader()('modules/stock/components/VoiceInventoryPanel.tsx');
  let tree, pending; const applied = [];
  act(() => { tree = TestRenderer.create(React.createElement(VoiceInventoryPanel, { products, existingRows: [{ productId: 'large', quantity: '8' }], disabled: false, onApply: rows => applied.push(rows), onPendingChange: value => { pending = value; } })); });
  t.after(() => act(() => tree.unmount()));
  const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join('');
  const click = label => act(() => tree.root.findAllByType('button').find(node => text(node) === label).props.onClick());
  const change = (label, value, checkbox = false) => act(() => tree.root.findByProps({ 'aria-label': label }).props.onChange({ target: checkbox ? { checked: value } : { value } }));
  change('Texto del inventario por voz', 'Revive XL de un litro, stock diez'); assert.equal(pending, true);
  click('Buscar coincidencias'); assert.equal(tree.root.findByProps({ 'aria-label': 'Producto reconocido 1' }).props.value, 'large');
  click('Agregar al conteo'); assert.equal(applied.length, 0); assert.match(text(tree.root), /confirma su nombre/);
  change('Confirmar nombre y presentación 1', true, true); click('Agregar al conteo'); assert.equal(applied.length, 0);
  change('Reemplazar conteo anterior 1', true, true); click('Agregar al conteo'); assert.deepEqual(applied[0], [{ productId: 'large', quantity: '10' }]); assert.equal(pending, false);
  change('Texto del inventario por voz', 'Revive XL 1 L stock 2; Revive XL 1 L stock 3'); click('Buscar coincidencias');
  change('Confirmar nombre y presentación 1', true, true); change('Confirmar nombre y presentación 2', true, true); change('Reemplazar conteo anterior 1', true, true); change('Reemplazar conteo anterior 2', true, true);
  click('Agregar al conteo'); assert.equal(applied.length, 1); assert.match(text(tree.root), /no se suman/);
});

test('the example audio speaks the sample and releases audio on closing', t => {
  const previousWindow = globalThis.window, previousUtterance = globalThis.SpeechSynthesisUtterance;
  let spoken, cancelled = false, tree;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window = { speechSynthesis: { getVoices: () => [], speak: utterance => { spoken = utterance; }, cancel: () => { cancelled = true; } } };
  const { VoiceInventoryPanel } = loader()('modules/stock/components/VoiceInventoryPanel.tsx');
  t.after(() => { if (tree) act(() => tree.unmount()); if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; if (previousUtterance === undefined) delete globalThis.SpeechSynthesisUtterance; else globalThis.SpeechSynthesisUtterance = previousUtterance; });
  act(() => { tree = TestRenderer.create(React.createElement(VoiceInventoryPanel, { products, existingRows: [], disabled: false, onApply() {}, onPendingChange() {} })); });
  act(() => tree.root.findAllByType('button').find(button => button.children.includes('Escuchar ejemplo')).props.onClick());
  assert.equal(spoken.text, 'Revive XL de un litro, stock diez'); assert.equal(spoken.lang, 'es-PE');
  act(() => tree.unmount()); tree = null; assert.equal(cancelled, true); assert.equal(spoken.onend, null);
});

test('inventory catalog loads every page and rejects incomplete responses', async () => {
  const pages = [];
  const api = { get: async (url, { params }) => { pages.push(params.page); return { data: { data: { data: params.page === 1 ? [product('1', 'A')] : [product('2', 'B')], total: 2 } } }; } };
  const { productService } = loader({ '../../../shared/services/api': { api } })('modules/products/services/productService.ts');
  assert.equal((await productService.getCatalogSnapshot()).data.length, 2); assert.deepEqual(pages, [1, 2]);
  api.get = async () => ({ data: { data: { data: [product('1', 'A')], total: 2 } } });
  await assert.rejects(productService.getCatalogSnapshot(), /catálogo completo/);
});

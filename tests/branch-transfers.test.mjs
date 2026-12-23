import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Module,createRequire} from 'node:module';
import path from 'node:path';
import React from 'react';
import TestRenderer,{act} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url),{QueryClient,QueryClientProvider}=require('@tanstack/react-query');
const base=fileURLToPath(new URL('../',import.meta.url)),delay=()=>new Promise(resolve=>setTimeout(resolve,5));
const text=node=>typeof node==='string'||typeof node==='number'?String(node):(node?.children||[]).map(text).join('');
async function harness(t,{role='ADMIN',mode='',page=false,transferEnabled=false}={}){
 const memory=new Map(),originalStorage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)}});t.after(()=>{if(originalStorage)Object.defineProperty(globalThis,'sessionStorage',originalStorage);else delete globalThis.sessionStorage;});
 const auth={user:{id:'admin',role},selectedBranch:{id:'sausal',name:'Sausal',companyIds:['company'],defaultCompanyId:'company'},branches:[{id:'sausal',name:'Sausal',companyIds:['company'],isActive:true},{id:'ascope',name:'Ascope',companyIds:['company'],isActive:true},{id:'paijan',name:'Paiján',companyIds:['company'],isActive:true}]};
 const companies=[{id:'company',name:'AGROMAX de prueba',isActive:true}],products=[{id:'p1',name:'Producto de prueba',unit:'UND',isActive:true,tracksLot:false}],writes=[],records=[],calls=[];let applied=0,nonce=0;
 const allBranches=auth.branches;auth.user.canTransferStock=transferEnabled;if(role==='VENDEDOR')auth.branches=allBranches.filter(b=>b.id==='sausal');
 const wrap=data=>({data:{data}});const api={get:async(url,options)=>{calls.push(url);if(url==='/stock/branch-transfers')return wrap({data:records,total:records.length});if(url.startsWith('/stock/branch-transfers/request/'))return wrap(records.find(record=>record.requestId===url.split('/').at(-1))||null);if(url==='/companies')return wrap(companies);if(url==='/products')return wrap({data:products,total:1});if(url==='/price-tiers')return wrap([]);if(url==='/stock-requests')return wrap({data:[],total:0});if(url==='/stock/branches')return wrap(auth.branches.map(branch=>({branchId:branch.id,branchName:branch.name,branchCode:branch.id,isCurrent:branch.id==='sausal'})));if(url==='/stock/availability/p1')return wrap({productId:'p1',branches:auth.branches.map(branch=>({branchId:branch.id,branchName:branch.name,quantity:branch.id==='sausal'?10-applied:applied,prices:[]}))});throw Error('Unexpected read '+url);},post:async(url,payload)=>{assert.equal(url,'/stock/branch-transfers');writes.push(structuredClone(payload));if(mode==='offline'&&writes.length===1)throw Error('Network offline');if(mode==='validation')throw Object.assign(Error('Stock insuficiente'),{response:{status:409,data:{message:['Stock insuficiente']}}});let record=records.find(row=>row.requestId===payload.requestId);if(!record){applied+=payload.items[0].quantity;record={id:'transfer',reference:'TS-00000001',...payload,fromBranchName:'Sausal',toBranchName:'Ascope',companyName:'AGROMAX de prueba',status:'COMPLETED',createdAt:'2026-11-22T15:00:00Z',transferredBy:'admin',transferredByName:'Administrador',items:payload.items.map(item=>({...item,productName:'Producto de prueba',unit:'Unidad',sourcePrevious:10,sourceCurrent:10-item.quantity,destinationPrevious:0,destinationCurrent:item.quantity,lots:[]}))};records.push(record);if(mode==='timeout')throw Error('Network timeout');}return wrap(record);}};
 const cache=new Map();const load=filename=>{if(cache.has(filename))return cache.get(filename).exports;const loaded=new Module(filename);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));cache.set(filename,loaded);const original=loaded.require.bind(loaded);loaded.require=specifier=>{if(specifier==='react-hot-toast')return {success(){},error(){}};if(specifier.startsWith('.')){const target=path.resolve(path.dirname(filename),specifier);if(target===path.join(base,'src/shared/services/api'))return {api};if(target===path.join(base,'src/app/providers/AuthProvider'))return {useAuth:()=>auth};if(target===path.join(base,'src/shared/components/SearchableSelect'))return {SearchableSelect:({value,onChange,options,placeholder})=>React.createElement('select',{'aria-label':placeholder,value,onChange:event=>onChange(event.target.value)},React.createElement('option',{value:''},'Seleccionar'),...options.map(option=>React.createElement('option',{key:option.value,value:option.value},option.label)))};const file=[target+'.ts',target+'.tsx'].find(existsSync);if(file)return load(file);}return original(specifier);};loaded._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);return loaded.exports;};
 const originalGet=api.get;api.get=async(url,params)=>{if(url==='/stock/branch-transfers/options'){calls.push(url);return wrap({branches:allBranches,sourceBranchIds:role==='ADMIN'?allBranches.map(b=>b.id):['sausal']});}return originalGet(url,params);};
 const location=page?'pages/StockRequestsPage':'components/DirectTransfersPanel',Component=load(path.join(base,'src/modules/stock-requests/'+location+'.tsx'))[page?'StockRequestsPage':'DirectTransfersPanel'];
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{retry:false}}});let tree;
 const render=()=>React.createElement(QueryClientProvider,{client},React.createElement(Component,{key:nonce,companies,products,initialCompanyId:'company'}));await act(async()=>{tree=TestRenderer.create(render());await delay();});const settle=async()=>{for(let i=0;i<5;i++)await act(async()=>{await delay();});};await settle();t.after(()=>{act(()=>tree.unmount());client.clear();});
 const change=async(label,value)=>{await act(async()=>tree.root.findByProps({'aria-label':label}).props.onChange({target:{value}}));await settle();};
 const button=label=>tree.root.findAllByType('button').find(b=>text(b)===label);const click=async label=>{const b=button(label);assert.ok(b,label);assert.ok(!b.props.disabled,label+' disabled');await act(async()=>b.props.onClick());await settle();};
 const prepare=async()=>{await change('Sucursal de destino','ascope');await change('Buscar producto 1','p1');await change('Cantidad a transferir 1','2');await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));await settle();};
 return {tree,auth,writes,records,memory,calls,change,click,button,prepare,settle,applied:()=>applied,remount:async()=>{nonce++;await act(async()=>tree.update(render()));await settle();}};
}

test('the administrator reviews a direct transfer and sees the stock history for both branches', async t => {
 const h = await harness(t);
 assert.equal(h.tree.root.findByProps({ 'aria-label': 'Sucursal de origen' }).props.value, 'sausal');
 assert.ok(!h.tree.root.findByProps({ 'aria-label': 'Sucursal de destino' }).findAllByType('option').some(option => option.props.value === 'sausal'));
 assert.equal(h.button('Revisar transferencia').props.disabled, true);
 await h.change('Sucursal de destino', 'ascope');
 await h.change('Buscar producto 1', 'p1');
 await h.change('Cantidad a transferir 1', '11');
 assert.equal(h.button('Revisar transferencia').props.disabled, true);
 await h.change('Cantidad a transferir 1', '2');
 await act(async () => h.tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));
 assert.equal(h.writes.length, 0);
 await h.click('Confirmar transferencia');
 assert.equal(h.writes.length, 1);
 assert.match(h.writes[0].requestId, /^[a-f\d-]{36}$/i);
 assert.equal(h.writes[0].fromBranchId, 'sausal');
 assert.equal(h.writes[0].toBranchId, 'ascope');
 assert.equal(h.applied(), 2);
 assert.ok(text(h.tree.root).includes('Transferencia completada'));
 const entry = h.tree.root.findByType('article');
 assert.match(text(entry), /Cantidad enviada2 unidades/);
 const origin = entry.findByProps({ 'aria-label': 'Salida de Sausal' });
 const destination = entry.findByProps({ 'aria-label': 'Ingreso a Ascope' });
 for (const panel of [origin, destination]) {
  assert.deepEqual(panel.findAllByType('dt').map(text), ['Antes', 'Después']);
 }
 assert.deepEqual(origin.findAllByType('dd').map(text), ['10', '8']);
 assert.deepEqual(destination.findAllByType('dd').map(text), ['0', '2']);
 assert.equal(h.memory.size, 0);
});

test('an uncertain response keeps the exact request and survives remounts without a duplicate transfer',async t=>{const h=await harness(t,{mode:'timeout'});await h.prepare();await h.click('Confirmar transferencia');assert.equal(h.applied(),2);assert.equal(h.memory.size,1);assert.ok(h.tree.root.findByType('fieldset').props.disabled);await h.remount();assert.ok(text(h.tree.root).includes('envío pendiente'));await h.click('Reintentar y comprobar');assert.equal(h.writes.length,1);assert.ok(h.calls.includes('/stock/branch-transfers/request/'+h.writes[0].requestId));assert.equal(h.applied(),2);assert.equal(h.records.length,1);assert.equal(h.memory.size,0);});

test('a known validation failure permits correcting the form and creates no transfer',async t=>{const h=await harness(t,{mode:'validation'});await h.prepare();await h.click('Confirmar transferencia');assert.ok(text(h.tree.root).includes('Stock insuficiente'));assert.equal(h.memory.size,0);assert.equal(h.applied(),0);assert.ok(!h.tree.root.findByType('fieldset').props.disabled);});

for(const role of ['VENDEDOR','ALMACENERO','CONTABILIDAD'])test(role+' has no direct-transfer action or administrative history queries',async t=>{const h=await harness(t,{role,page:true});assert.equal(h.button('Transferencia directa'),undefined);assert.equal(h.calls.some(url=>url==='/stock/branch-transfers'),false);assert.equal(h.writes.length,0);});

test('a failure before reaching the server retries the same request once connectivity returns',async t=>{const h=await harness(t,{mode:'offline'});await h.prepare();await h.click('Confirmar transferencia');assert.equal(h.applied(),0);await h.click('Reintentar y comprobar');assert.deepEqual(h.writes[1],h.writes[0]);assert.equal(h.applied(),2);assert.equal(h.memory.size,0);});

test('a permitted seller sees destinations beyond their assigned branch and transfers only from Sausal',async t=>{
 const h=await harness(t,{role:'VENDEDOR',transferEnabled:true,page:true});
 assert.deepEqual(h.auth.branches.map(b=>b.id),['sausal']);
 assert.deepEqual(h.tree.root.findByProps({'aria-label':'Sucursal de origen'}).findAllByType('option').map(o=>o.props.value).filter(Boolean),['sausal']);
 assert.ok(h.tree.root.findByProps({'aria-label':'Sucursal de destino'}).findAllByType('option').some(o=>o.props.value==='ascope'));
 assert.deepEqual(h.tree.root.findByProps({'aria-label':'Sucursal del historial de transferencias'}).findAllByType('option').map(o=>o.props.value),['sausal']);
 assert.equal(h.calls.includes('/stock-requests'),false);
 await h.prepare();await h.click('Confirmar transferencia');assert.equal(h.writes.length,1);assert.equal(h.writes[0].fromBranchId,'sausal');assert.equal(h.writes[0].toBranchId,'ascope');assert.equal(h.applied(),2);
});

test('a seller cannot use a forged origin even when their transfer permission is enabled',async t=>{
 const h=await harness(t,{role:'VENDEDOR',transferEnabled:true,page:true});await h.change('Sucursal de destino','paijan');await h.change('Buscar producto 1','p1');await h.change('Cantidad a transferir 1','2');await h.change('Sucursal de origen','ascope');assert.equal(h.button('Revisar transferencia').props.disabled,true);assert.equal(h.writes.length,0);
});

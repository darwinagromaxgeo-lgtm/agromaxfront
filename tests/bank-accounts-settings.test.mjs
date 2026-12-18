import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire, Module } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url),{QueryClient,QueryClientProvider}=require('@tanstack/react-query');
const text=node=>typeof node==='string'?node:(node?.children||[]).map(text).join('');
// Shared components, hooks and utilities used by the page are compiled from source as well.
const sharedCache=new Map();
function loadShared(filename){
 if(sharedCache.has(filename))return sharedCache.get(filename).exports;
 const loaded=new Module(filename);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));sharedCache.set(filename,loaded);const original=loaded.require.bind(loaded);
 loaded.require=specifier=>{if(specifier.startsWith('.')){const dependency=[path.resolve(path.dirname(filename),specifier)+'.ts',path.resolve(path.dirname(filename),specifier)+'.tsx'].find(existsSync);if(dependency)return loadShared(dependency);}return original(specifier);};
 loaded._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);return loaded.exports;
}
test('administrator saves bank accounts for the selected company, retains leading zeroes and reloads safely after conflicts',async t=>{
 const companies=[{id:'company1',name:'Empresa uno',ruc:'20600000001',isActive:true,bankAccountsRevision:2,bankAccounts:[]},{id:'company2',name:'Empresa dos',ruc:'20600000002',isActive:true,bankAccountsRevision:0,bankAccounts:[]}];
 let fail=false;const writes=[];
 const filename=fileURLToPath(new URL('../src/modules/settings/pages/BankAccountsPage.tsx',import.meta.url));const loaded=new Module(filename);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(fileURLToPath(new URL('../',import.meta.url)));const original=loaded.require.bind(loaded);
 loaded.require=specifier=>{
  if(specifier==='react-hot-toast')return {success(){}};
  if(specifier==='../../companies/hooks/useCompanies')return {useCompanies:()=>({data:companies,refetch:async()=>({data:companies})})};
  if(specifier==='../../companies/services/companyService')return {companyService:{saveBankAccounts:async(id,accounts,expectedRevision)=>{writes.push({id,accounts,expectedRevision});if(fail)throw {response:{data:{message:'Otro administrador actualizó las cuentas'}}};return {...companies.find(c=>c.id===id),bankAccounts:accounts,bankAccountsRevision:expectedRevision+1};}}};
  if(specifier.startsWith('.')){const dependency=[path.resolve(path.dirname(filename),specifier)+'.ts',path.resolve(path.dirname(filename),specifier)+'.tsx'].find(existsSync);if(dependency)return loadShared(dependency);}
  return original(specifier);
 };
 loaded._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 const client=new QueryClient({defaultOptions:{mutations:{retry:false}}});let tree;
 const settle=async()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
 await act(async()=>{tree=TestRenderer.create(React.createElement(QueryClientProvider,{client},React.createElement(loaded.exports.BankAccountsPage)));});await settle();t.after(()=>{act(()=>tree.unmount());client.clear();});
 const click=async label=>{const button=tree.root.findAllByType('button').find(button=>text(button).trim()===label);assert.ok(button,label);await act(async()=>button.props.onClick());await settle();};
 const field=async(label,value)=>act(async()=>tree.root.findByProps({'aria-label':label}).props.onChange({target:{value}}));
 await click('Agregar cuenta');await field('Banco 1','Banco de prueba');await field('Número de cuenta 1','001234567890');await field('CCI 1','00123456789012345678');
 await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));await settle();
 assert.equal(writes[0].id,'company1');assert.equal(writes[0].expectedRevision,2);assert.equal(writes[0].accounts[0].accountNumber,'001234567890');assert.equal(writes[0].accounts[0].holder,'Empresa uno');
 await click('Agregar billetera');
 assert.equal(tree.root.findByProps({'aria-label':'Tipo de cuenta 2'}).props.value,'YAPE');
 assert.equal(tree.root.findAllByProps({'aria-label':'CCI 2'}).length,0);
 assert.equal(tree.root.findAllByProps({'aria-label':'Banco 2'}).length,0);
 assert.equal(tree.root.findByProps({'aria-label':'Moneda 2'}).props.disabled,true);
 assert.equal(tree.root.findByProps({'aria-label':'Número de celular 2'}).props.pattern,'9[0-9]{8}');
 await field('Número de celular 2','900 000-001');await field('Titular 2','Titular de billetera');
 await field('Tipo de cuenta 2','PLIN');
 assert.equal(tree.root.findByProps({'aria-label':'Número de celular 2'}).props.value,'900000001');
 await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));await settle();
 assert.deepEqual(writes[1].accounts[1],{type:'PLIN',bank:'Plin',currency:'PEN',accountNumber:'900000001',cci:undefined,holder:'Titular de billetera',isActive:true});
 assert.equal(writes[1].expectedRevision,3);
 assert.equal(tree.root.findByProps({'aria-label':'Tipo de cuenta 2'}).props.value,'PLIN','Saved wallet type remains selected');
 await field('Tipo de cuenta 2','BANK');
 assert.equal(tree.root.findByProps({'aria-label':'Número de cuenta 2'}).props.value,'','A phone must not become a bank account by changing its type');
 assert.equal(tree.root.findByProps({'aria-label':'CCI 2'}).props.value,'');
 assert.equal(tree.root.findByProps({'aria-label':'Moneda 2'}).props.disabled,false);
 await act(async()=>tree.root.findByProps({'aria-label':'Eliminar cuenta bancaria 2'}).props.onClick());
 fail=true;await field('Banco 1','Cambio sin guardar');await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));await settle();
 assert.equal(tree.root.findByProps({'aria-label':'Banco 1'}).props.value,'Cambio sin guardar');assert.ok(text(tree.root).includes('Otro administrador'));
 await field('Empresa emisora','company2');await settle();assert.equal(tree.root.findAllByProps({'aria-label':'Banco 1'}).length,0,'Accounts must not carry over to a different issuer');
});

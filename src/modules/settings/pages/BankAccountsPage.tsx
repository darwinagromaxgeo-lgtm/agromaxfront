import { SelectField } from '../../../shared/components/SelectField';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Landmark, Plus, RefreshCw, Save, Smartphone, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { companyService } from '../../companies/services/companyService';
import type { Company, CompanyBankAccount } from '../../../shared/types';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Button } from '../../../shared/components/Button';
import { confirmDiscardChanges, useUnsavedChanges } from '../../../shared/hooks/useUnsavedChanges';
import { apiErrorMessage } from '../../../shared/utils/apiError';

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500';
export function BankAccountsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch, isFetching } = useCompanies();
  const companies: Company[] = Array.isArray(data) ? data : [];
  const [companyId, setCompanyId] = useState('');
  const currentCompany = useRef(companyId); currentCompany.current = companyId;
  const [loadedId, setLoadedId] = useState('');
  const [accounts, setAccounts] = useState<CompanyBankAccount[]>([]);
  const [revision, setRevision] = useState(0);
  const [baseline, setBaseline] = useState('[]');
  const [error, setError] = useState('');
  const company = companies.find(item => item.id === companyId);
  const load = (item: Company) => {
    const values = (item.bankAccounts || []).map(account => ({ ...account, type: account.type || 'BANK' as const, cci: account.cci || '' }));
    setAccounts(values); setBaseline(JSON.stringify(values)); setRevision(item.bankAccountsRevision || 0); setLoadedId(item.id); setError('');
  };
  useEffect(() => { if (!companyId && companies.length) setCompanyId(companies.find(item => item.isActive)?.id || companies[0].id); }, [companyId, companies]);
  useEffect(() => { if (company && company.id !== loadedId) load(company); }, [company, loadedId]);
  const save = useMutation({
    mutationFn: ({ id, values, expectedRevision }: { id: string; values: CompanyBankAccount[]; expectedRevision: number }) => companyService.saveBankAccounts(id, values.map(account => ({ ...account, cci: account.cci?.trim() || undefined })), expectedRevision),
    onSuccess: (result: Company) => {
      queryClient.setQueryData<Company[]>(['companies'], previous => previous?.map(item => item.id === result.id ? result : item));
      if (currentCompany.current === result.id) load(result);
      toast.success('Cuentas y billeteras guardadas');
    },
    onError: (failure: unknown) => setError(apiErrorMessage(failure, 'No se pudieron guardar las cuentas. Tus cambios se conservan')),
  });
  const dirty = JSON.stringify(accounts) !== baseline;
  useUnsavedChanges(dirty, 'Hay cuentas o billeteras sin guardar.');
  const changeCompany = (id: string) => { if (id === companyId || !dirty || confirmDiscardChanges('cambiar de empresa')) setCompanyId(id); };
  const edit = (index: number, patch: Partial<CompanyBankAccount>) => setAccounts(previous => previous.map((account, position) => position === index ? { ...account, ...patch } : account));
  const add = (type: NonNullable<CompanyBankAccount['type']>) => setAccounts(previous => [...previous, {
    type, bank: type === 'YAPE' ? 'Yape' : type === 'PLIN' ? 'Plin' : '', currency: 'PEN', accountNumber: '', cci: '', holder: company?.name || '', isActive: true,
  }]);
  const changeType = (index: number, type: NonNullable<CompanyBankAccount['type']>) => {
    const account = accounts[index];
    const wasWallet = account.type === 'YAPE' || account.type === 'PLIN';
    const wallet = type !== 'BANK';
    edit(index, {
      type, bank: type === 'YAPE' ? 'Yape' : type === 'PLIN' ? 'Plin' : '',
      accountNumber: wallet === wasWallet ? account.accountNumber : '', cci: '', currency: wallet ? 'PEN' : account.currency,
    });
  };
  const reload = async () => { if (dirty && !confirmDiscardChanges('volver a cargar')) return; const result = await refetch(); const latest = result.data?.find((item: Company) => item.id === currentCompany.current); if (latest) load(latest); };
  return <div className="space-y-6">
    <PageHeader title="Cuentas y billeteras" subtitle="Añade cuentas bancarias, Yape o Plin para cada empresa. Las cuentas activas aparecerán en sus cotizaciones y notas de venta." icon={Landmark} />
    {isError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">No se pudieron cargar las empresas. <button className="font-semibold underline" onClick={() => refetch()}>Volver a intentar</button></div> : <>
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-card"><label className="text-sm font-semibold text-gray-700">Empresa emisora<SelectField aria-label="Empresa emisora" className={field} value={companyId} disabled={isLoading || save.isPending} onChange={event => changeCompany(event.target.value)}><option value="">{isLoading ? 'Cargando empresas…' : 'Selecciona una empresa'}</option>{companies.map(item => <option key={item.id} value={item.id}>{item.name} · RUC {item.ruc}{item.isActive ? '' : ' · Inactiva'}</option>)}</SelectField></label></div>
    {company && loadedId === company.id && <form onSubmit={event => { event.preventDefault(); setError(''); save.mutate({ id: company.id, values: accounts, expectedRevision: revision }); }} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-gray-800">Cuentas de {company.name}</h2><div className="flex flex-wrap gap-2"><Button variant="secondary" icon={Plus} disabled={accounts.length >= 20 || save.isPending} onClick={() => add('BANK')}>Agregar cuenta</Button><Button variant="secondary" icon={Smartphone} disabled={accounts.length >= 20 || save.isPending} onClick={() => add('YAPE')}>Agregar billetera</Button></div></div>
      {!accounts.length && <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">Esta empresa todavía no tiene cuentas ni billeteras configuradas.</div>}
      {accounts.map((account, index) => {
        const wallet = account.type === 'YAPE' || account.type === 'PLIN';
        return <fieldset key={`${company.id}:${index}`} disabled={save.isPending} className="rounded-xl border border-gray-200 bg-white p-4">
        <legend className="px-2 text-sm font-semibold text-gray-700">{wallet ? (account.type === 'YAPE' ? 'Yape' : 'Plin') : 'Cuenta bancaria'} {index + 1}</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm text-gray-600">Tipo de cuenta<SelectField aria-label={`Tipo de cuenta ${index + 1}`} className={field} value={account.type || 'BANK'} onChange={event => changeType(index, event.target.value as NonNullable<CompanyBankAccount['type']>)}><option value="BANK">Cuenta bancaria</option><option value="YAPE">Yape</option><option value="PLIN">Plin</option></SelectField></label>
          {!wallet && <label className="text-sm text-gray-600">Banco<input aria-label={`Banco ${index + 1}`} className={field} value={account.bank} maxLength={80} required placeholder="Nombre del banco" onChange={event => edit(index, { bank: event.target.value })} /></label>}
          <label className="text-sm text-gray-600">Moneda<SelectField aria-label={`Moneda ${index + 1}`} className={field} value={account.currency} disabled={wallet} onChange={event => edit(index, { currency: event.target.value as 'PEN' | 'USD' })}><option value="PEN">Soles (PEN)</option>{!wallet && <option value="USD">Dólares (USD)</option>}</SelectField></label>
          <label className="text-sm text-gray-600">{wallet ? 'Número de celular' : 'Número de cuenta'}<input aria-label={`${wallet ? 'Número de celular' : 'Número de cuenta'} ${index + 1}`} className={field} type={wallet ? 'tel' : 'text'} inputMode="numeric" pattern={wallet ? '9[0-9]{8}' : '[0-9]{6,34}'} minLength={wallet ? 9 : 6} maxLength={wallet ? 9 : 34} placeholder={wallet ? '9XXXXXXXX' : undefined} title={wallet ? 'Ingresa 9 dígitos, comenzando con 9' : undefined} required value={account.accountNumber} onChange={event => edit(index, { accountNumber: event.target.value.replace(/[\s-]/g, '') })} /></label>
          {!wallet && <label className="text-sm text-gray-600">CCI (opcional)<input aria-label={`CCI ${index + 1}`} className={field} inputMode="numeric" pattern="[0-9]{20}" maxLength={20} value={account.cci || ''} placeholder="20 dígitos" onChange={event => edit(index, { cci: event.target.value.replace(/[\s-]/g, '') })} /></label>}
          <label className="text-sm text-gray-600 sm:col-span-2">Titular<input aria-label={`Titular ${index + 1}`} className={field} value={account.holder} required maxLength={160} onChange={event => edit(index, { holder: event.target.value })} /></label>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><label className="inline-flex items-center gap-2 text-sm text-gray-600"><input type="checkbox" checked={account.isActive} onChange={event => edit(index, { isActive: event.target.checked })} /> Mostrar en cotizaciones y notas de venta</label><button type="button" aria-label={`Eliminar ${wallet ? 'billetera' : 'cuenta bancaria'} ${index + 1}`} className="inline-flex items-center gap-1.5 text-sm text-red-600" onClick={() => setAccounts(previous => previous.filter((_, position) => position !== index))}><Trash2 size={15} /> Eliminar</button></div>
      </fieldset>; })}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">{dirty && <span className="mr-auto self-center text-sm font-medium text-amber-700">Cambios sin guardar</span>}<Button variant="secondary" icon={RefreshCw} disabled={save.isPending || isFetching} onClick={reload}>Volver a cargar</Button><Button type="submit" icon={Save} disabled={!dirty || isFetching} loading={save.isPending} loadingText="Guardando…">Guardar cuentas</Button></div>
    </form>}
    </>}
  </div>;
}

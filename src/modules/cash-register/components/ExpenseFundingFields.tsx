import { SelectField } from '../../../shared/components/SelectField';
import { useId } from 'react';
import type { CashRegisterEntry } from '../../../shared/types';
import { money } from './CashOverview';
import { expenseFundingPayload, type ExpenseFundingDraft } from '../utils/expenseFunding';

export function ExpenseFundingFields({ value, amount, onChange, availableCash, optional = false, nonCashMethod = false }: {
  value: ExpenseFundingDraft;
  amount: number;
  onChange: (draft: ExpenseFundingDraft) => void;
  availableCash?: number;
  optional?: boolean;
  /** The selected payment method is digital (Yape, transferencia…): no bills leave the drawer. */
  nonCashMethod?: boolean;
}) {
  const id = useId();
  const funding = expenseFundingPayload(value, amount);
  const registerAmount = funding?.amountFromRegister;
  return <fieldset className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5">
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold text-gray-800">Origen del dinero</label>
      <SelectField id={id} value={value.source} required={!optional} onChange={event => onChange({ ...value, source: event.target.value as ExpenseFundingDraft['source'] })} className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
        <option value="">{optional ? 'Origen sin registrar' : 'Selecciona de dónde salió el dinero'}</option>
        <option value="REGISTER">Caja del día</option>
        <option value="EXTERNAL">Otra caja o fondo</option>
        <option value="MIXED">Parte de esta caja y parte de otra</option>
      </SelectField>
    </div>
    {nonCashMethod && <p className="text-xs text-gray-600">Pago sin efectivo: elige «Caja del día» si se descuenta del saldo de esta caja, u «Otra caja o fondo» si lo cubrió otra cuenta. El efectivo esperado no cambia.</p>}
    {value.source === 'MIXED' && <label className="block text-sm font-medium text-gray-700">
      Monto que sale de esta caja
      <input type="number" min="0.01" step="0.01" max={amount > 0 ? (Math.round(amount * 100) - 1) / 100 : undefined} required value={value.registerAmount} onChange={event => onChange({ ...value, registerAmount: event.target.value })} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" />
    </label>}
    {(value.source === 'MIXED' || value.source === 'EXTERNAL') && <label className="block text-sm font-medium text-gray-700">
      ¿De qué caja o fondo viene?
      <input value={value.note} onChange={event => onChange({ ...value, note: event.target.value })} required maxLength={160} placeholder="Ej. Caja de Ascope del 10/12" className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" />
    </label>}
    {availableCash !== undefined && <div className="text-xs text-gray-700">
      Efectivo disponible {money(Math.max(0, availableCash))}
      {registerAmount !== undefined && registerAmount > Math.max(0, availableCash) &&
        <p role="alert" className="mt-1 font-semibold text-red-700">El monto que sale de esta caja supera el efectivo disponible.</p>}
    </div>}
    {registerAmount !== undefined && registerAmount < amount && <p className="text-xs text-gray-700">
      De esta caja <strong>{money(registerAmount)}</strong> · De otra caja o fondo <strong>{money(amount - registerAmount)}</strong>.
      El saldo se actualiza por la parte que sale de esta caja.
    </p>}
  </fieldset>;
}

export function ExpenseFundingDetail({ entry }: { entry: CashRegisterEntry }) {
  if (entry.type !== 'EXPENSE') return null;
  const amount = entry.amountFromRegister;
  if (amount == null) return <p className="mt-1 text-xs text-gray-500">Origen sin registrar</p>;
  if (amount === entry.amount) return <p className="mt-1 text-xs font-medium text-gray-600">Caja del día</p>;
  return <div className="mt-1 space-y-0.5 text-xs text-indigo-700">
    {amount > 0 && <p>Caja del día {money(amount)}</p>}
    <p>Otra caja o fondo {money(entry.amount - amount)}</p>
    {entry.fundingNote && <p className="break-words text-gray-600">{entry.fundingNote}</p>}
  </div>;
}

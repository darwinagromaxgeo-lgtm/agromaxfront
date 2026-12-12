import type { CashRegisterEntry } from '../../../shared/types';
import { cashMethodKey, entryPaymentMethod, registerExpense } from './cashSummary';

export interface ExpenseFundingDraft {
  source: '' | 'REGISTER' | 'EXTERNAL' | 'MIXED';
  registerAmount: string;
  note: string;
}

export const emptyExpenseFunding: ExpenseFundingDraft = { source: '', registerAmount: '', note: '' };

export function expenseFundingDraft(entry: CashRegisterEntry): ExpenseFundingDraft {
  if (entry.amountFromRegister == null) return emptyExpenseFunding;
  const registerAmount = entry.amountFromRegister;
  return {
    source: registerAmount === 0 ? 'EXTERNAL' : registerAmount === entry.amount ? 'REGISTER' : 'MIXED',
    registerAmount: String(registerAmount),
    note: entry.fundingNote ?? '',
  };
}

export function expenseFundingPayload(funding: ExpenseFundingDraft, amount: number) {
  if (!funding.source || amount <= 0) return undefined;
  const registerAmount = funding.source === 'REGISTER' ? amount : funding.source === 'EXTERNAL' ? 0 : Number(funding.registerAmount);
  const note = funding.note.trim();
  if (funding.source === 'MIXED' && (!Number.isFinite(registerAmount) || registerAmount <= 0 || registerAmount >= amount)) return undefined;
  if (funding.source !== 'REGISTER' && !note) return undefined;
  return { amountFromRegister: registerAmount, fundingNote: funding.source === 'REGISTER' ? undefined : note };
}

export function cashBalancesForExpenses(openingBalance: number, entries: CashRegisterEntry[]) {
  let balance = Math.round(openingBalance * 100);
  const balances = new Map<string, { before: number; after: number }>();
  for (const entry of entries) {
    if (entry.isDeleted || cashMethodKey(entryPaymentMethod(entry)) !== 'efectivo') continue;
    if (entry.type === 'INCOME') {
      balance += Math.round(entry.amount * 100);
      continue;
    }
    const drawn = Math.round(registerExpense(entry) * 100);
    if (drawn <= 0) continue;
    const before = balance;
    balance -= drawn;
    balances.set(entry.id, { before: before / 100, after: balance / 100 });
  }
  return balances;
}

import type { CashRegisterEntry } from '../../../shared/types';
import { cashMethodKey, entryPaymentMethod } from './cashSummary';

export interface EntryGroup {
  /** Identifier shared by movements of the same transaction. */
  groupId?: string;
  /** Sum of the entries included in the group. */
  total?: number;
  /** Entries that make up the group. For singletons this has length 1. */
  entries: CashRegisterEntry[];
}

export function groupEntries(entries: CashRegisterEntry[], groupSales = false): EntryGroup[] {
  const byId = new Map<string, EntryGroup>();
  const groups: EntryGroup[] = [];
  for (const entry of entries) {
    const groupId = groupSales && entry.category === 'SALE' && entry.type === 'INCOME' && entry.referenceId
      ? `sale:${entry.referenceId}`
      : entry.paymentGroupId;
    if (groupId) {
      const key = `${groupId}:${Boolean(entry.isDeleted)}`;
      let group = byId.get(key);
      if (!group) { group = { groupId: key, entries: [], total: 0 }; byId.set(key, group); groups.push(group); }
      group.entries.push(entry);
      group.total = (Math.round((group.total || 0) * 100) + Math.round(entry.amount * 100)) / 100;
    } else {
      groups.push({ entries: [entry] });
    }
  }
  return groups;
}

export function groupPaymentAmounts(entries: CashRegisterEntry[]) {
  const methods = new Map<string, { key: string; name: string; cents: number }>();
  for (const entry of entries) {
    const method = entryPaymentMethod(entry);
    const key = cashMethodKey(method) || '__unknown';
    const payment = methods.get(key) ?? {
      key,
      name: key === 'efectivo' ? 'Efectivo' : method || 'Sin identificar',
      cents: 0,
    };
    payment.cents += Math.round(entry.amount * 100);
    methods.set(key, payment);
  }
  return [...methods.values()].map(({ key, name, cents }) => ({ key, name, amount: cents / 100 }));
}

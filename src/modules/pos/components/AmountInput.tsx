import { forwardRef, useEffect, useState, type InputHTMLAttributes } from 'react';

/** Accepts "0.50", "100,5" or "150" and returns the amount rounded to cents (0 when empty). */
export function parseAmount(text: string): number {
  const amount = Number(text.replace(',', '.'));
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
}

/** Keeps digits and one decimal separator (comma or dot), with at most two decimals. */
function cleanAmount(raw: string): string {
  const text = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const dot = text.indexOf('.');
  return dot < 0 ? text : text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '').slice(0, 2);
}

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & { value: number; onValueChange: (amount: number) => void };

/**
 * Money field that keeps what the cashier types ("0.", "0.5") instead of
 * reformatting it on every keystroke, and understands a decimal comma.
 */
export const AmountInput = forwardRef<HTMLInputElement, Props>(function AmountInput({ value, onValueChange, ...rest }, ref) {
  const [text, setText] = useState(value ? String(value) : '');
  useEffect(() => { setText(current => parseAmount(current) === value ? current : value ? String(value) : ''); }, [value]);
  return <input ref={ref} type="text" inputMode="decimal" autoComplete="off" value={text}
    onChange={event => { const next = cleanAmount(event.target.value); setText(next); onValueChange(parseAmount(next)); }} {...rest} />;
});

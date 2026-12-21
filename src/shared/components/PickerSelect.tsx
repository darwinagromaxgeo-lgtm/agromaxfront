import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type PickerOption = { value: string; label: string; hint?: string };

/**
 * Looks like a regular select, but opens a styled list instead of the browser's
 * native one (which renders as a flat grey block and can't be styled).
 * Keyboard: Enter/Space/↓ open, ↑/↓ move, Enter selects, Escape closes.
 */
export function PickerSelect({ label, value, options, onChange, disabled = false, title, className = '' }: {
  /** Accessible name; the visible label lives next to the field. */
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);
  const inert = disabled;

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    const onDown = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, options, value]);

  const choose = (option?: PickerOption) => {
    if (option) onChange(option.value);
    setOpen(false);
    button.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (inert) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active]); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={root} className={`relative min-w-0 ${className}`}>
      <button ref={button} type="button" disabled={inert} title={title || selected?.label} aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        onClick={() => setOpen((v) => !v)} onKeyDown={onKeyDown}
        className={`flex w-full min-w-0 items-center gap-2 rounded-lg border bg-gray-50 px-2 py-1.5 text-left text-sm text-gray-800 transition-colors focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-default disabled:opacity-70 ${open ? 'border-primary-500 bg-white ring-2 ring-primary-500' : 'border-gray-200'}`}>
        <span className="min-w-0 flex-1 truncate">{selected?.label || 'Seleccionar'}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id={listId} role="listbox" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}
          className={`absolute inset-x-0 top-full z-40 mt-1 max-h-64 overflow-auto rounded-xl border border-gray-200 bg-white p-1 shadow-card-hover`}>
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={isSelected} onMouseEnter={() => setActive(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(option)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${index === active ? 'bg-gray-100' : ''} ${isSelected ? 'font-semibold text-primary-700' : 'text-gray-700'}`}>
                <span className="min-w-0 flex-1">
                  <span className="block">{option.label}</span>
                  {option.hint && <span className="block text-xs font-normal text-gray-400">{option.hint}</span>}
                </span>
                {isSelected && <Check size={15} aria-hidden="true" className="shrink-0 text-primary-600" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

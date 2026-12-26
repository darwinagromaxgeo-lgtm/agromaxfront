import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useDropdownPosition } from '../hooks/useDropdownPosition';

export type PickerOption = { value: string; label: string; hint?: string; disabled?: boolean };

interface PickerSelectProps {
  label?: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  labelledBy?: string;
  id?: string;
  title?: string;
  autoFocus?: boolean;
  className?: string;
}

export const PickerSelect = forwardRef<HTMLButtonElement, PickerSelectProps>(function PickerSelect({
  label, value, options, onChange, disabled, required, invalid, describedBy, labelledBy, id, title, autoFocus,
  className = 'w-full',
}, ref) {
  const [requestedOpen, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const listId = useId();
  const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
  const selected = options.findIndex(option => option.value === value);
  const open = requestedOpen && !disabled;
  const position = useDropdownPosition(trigger, open);
  useImperativeHandle(ref, () => trigger.current!, []);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (position) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, !!position]);

  const openAt = (last = false) => {
    setActive(enabled.includes(selected) ? selected : (last ? enabled[enabled.length - 1] : enabled[0]) ?? -1);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (option && !option.disabled && option.value !== value) onChange(option.value);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === 'Tab') {
      setOpen(false);
    } else if (key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openAt(key === 'ArrowUp');
      else {
        const current = enabled.indexOf(active);
        setActive(enabled[Math.max(0, Math.min(enabled.length - 1, current + (key === 'ArrowDown' ? 1 : -1)))] ?? -1);
      }
    } else if (open && (key === 'Home' || key === 'End')) {
      event.preventDefault();
      setActive((key === 'Home' ? enabled[0] : enabled[enabled.length - 1]) ?? -1);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (open) choose(active);
      else openAt();
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const letter = key.toLocaleLowerCase('es');
      const recent = event.timeStamp - typeahead.current.at < 650 ? typeahead.current.text : '';
      const text = recent === letter ? letter : recent + letter;
      typeahead.current = { text, at: event.timeStamp };
      const offset = enabled.indexOf(open ? active : selected) + 1;
      const candidates = [...enabled.slice(offset), ...enabled.slice(0, offset)];
      const match = candidates.find(index => options[index].label.toLocaleLowerCase('es').startsWith(text));
      if (match !== undefined) {
        event.preventDefault();
        setActive(match);
        setOpen(true);
      }
    }
  };

  return (
    <>
      <button
        ref={trigger} id={id} type="button" role="combobox" disabled={disabled} autoFocus={autoFocus}
        title={title || options[selected]?.label}
        aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy}
        aria-haspopup="listbox" aria-expanded={open} aria-required={required || undefined}
        aria-invalid={invalid || undefined} aria-controls={open && position ? listId : undefined}
        aria-activedescendant={open && position && options[active] ? `${listId}-${active}` : undefined}
        onClick={() => open ? setOpen(false) : openAt()} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
        className={`dropdown-trigger ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{options[selected]?.label || 'Seleccionar'}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && position && createPortal(
        <ul ref={list} id={listId} role="listbox" aria-label={label || 'Opciones'} className="dropdown-panel" style={position}>
          {options.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-gray-500">Sin opciones</li>}
          {options.map((option, index) => (
            <li
              key={option.value} id={`${listId}-${index}`} role="option"
              aria-selected={index === selected} aria-disabled={option.disabled || undefined}
              data-active={index === active || undefined}
              onMouseDown={event => event.preventDefault()} onClick={() => { if (!option.disabled) choose(index); }}
              className="dropdown-option"
            >
              <span className="min-w-0 break-words">
                <span className="block">{option.label}</span>
                {option.hint && <span className="block text-xs font-normal text-gray-500">{option.hint}</span>}
              </span>
              {index === selected && <Check size={16} aria-hidden="true" className="shrink-0 text-primary-700" />}
            </li>
          ))}
        </ul>, document.body,
      )}
    </>
  );
});

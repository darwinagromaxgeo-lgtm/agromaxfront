import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { useDropdownPosition } from '../hooks/useDropdownPosition';

interface Option { value: string; label: string; sublabel?: string; }
interface SearchableSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  minChars?: number;
  ariaLabel?: string;
  allowCustom?: boolean;
  invalid?: boolean;
  maxLength?: number;
  onSearchChange?: (search: string) => void;
  selectedLabel?: string;
  loading?: boolean;
}

export function SearchableSelect({
  options, value, onChange, placeholder = 'Buscar...', required, className = '', minChars = 2,
  ariaLabel, allowCustom = false, invalid, maxLength, onSearchChange, selectedLabel, loading,
}: SearchableSelectProps) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const position = useDropdownPosition(input, open);

  const selected = selectedLabel || options.find(option => option.value === value)?.label || (allowCustom ? value : '');
  const query = search.trim().toLocaleLowerCase('es');
  const filtered = open && query.length >= minChars && !loading
    ? onSearchChange ? options : options.filter(option => option.label.toLocaleLowerCase('es').includes(query) || option.sublabel?.toLocaleLowerCase('es').includes(query))
    : [];

  useEffect(() => {
    if (position && active >= 0) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, !!position]);

  const show = () => {
    setSearch(allowCustom ? value : '');
    setActive(-1);
    setOpen(true);
  };

  const choose = (option: Option) => {
    onChange(option.value);
    setOpen(false);
  };

  const clear = () => {
    onChange('');
    onSearchChange?.('');
    input.current?.focus();
    setSearch('');
    setActive(-1);
    setOpen(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) show();
      else setActive(index => event.key === 'ArrowDown' ? Math.min(filtered.length - 1, index + 1)
        : index <= 0 ? filtered.length - 1 : index - 1);
    } else if (event.key === 'Enter' && open && filtered[active]) {
      event.preventDefault();
      choose(filtered[active]);
    }
  };

  return (
    <div className="relative" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <input
        ref={input} type="text" role="combobox" value={open ? search : selected}
        aria-label={ariaLabel || placeholder} aria-autocomplete="list" aria-expanded={open}
        aria-controls={open && position ? listId : undefined}
        aria-activedescendant={open && position && filtered[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        onChange={event => {
          const text = event.target.value;
          setSearch(text);
          setActive(-1);
          setOpen(true);
          onSearchChange?.(text);
          if (allowCustom || !text) onChange(text);
        }}
        onFocus={show}
        onClick={() => { if (!open) show(); }}
        onKeyDown={onKeyDown}
        placeholder={placeholder} required={required} maxLength={maxLength} autoComplete="off"
        className={`dropdown-trigger w-full pr-8 ${className}`}
      />
      {value ? (
        <button
          type="button" onClick={clear} aria-label="Quitar selección" title="Quitar selección"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        >
          <X size={15} aria-hidden="true" />
        </button>
      ) : (
        <ChevronDown size={16} aria-hidden="true" className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      )}
      {open && position && createPortal(
        <div ref={list} id={listId} role="listbox" aria-label={ariaLabel || placeholder} className="dropdown-panel" style={position}>
          {filtered.length ? filtered.map((option, index) => (
            <div
              key={option.value} id={`${listId}-${index}`} role="option" aria-selected={option.value === value}
              data-active={index === active || undefined}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}
              className="dropdown-option"
            >
              <span className="min-w-0 break-words">
                <span className="block">{option.label}</span>
                {option.sublabel && <span className="block text-xs text-gray-500">{option.sublabel}</span>}
              </span>
              {option.value === value && <Check size={16} aria-hidden="true" className="shrink-0 text-primary-700" />}
            </div>
          )) : (
            <p role="status" className="px-3 py-2 text-xs text-gray-600">
              {query.length < minChars ? `Escribe al menos ${minChars} ${minChars === 1 ? 'carácter' : 'caracteres' }…`
                : loading ? 'Buscando…' : allowCustom ? 'Puedes usar el texto ingresado.' : 'Sin resultados'}
            </p>
          )}
        </div>, document.body,
      )}
    </div>
  );
}

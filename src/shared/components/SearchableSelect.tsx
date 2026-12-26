import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface Option { value: string; label: string; sublabel?: string; }
interface SearchableSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  minChars?: number;
  /** Accessible name when the visible label is not a <label> for this input. */
  ariaLabel?: string;
}

export function SearchableSelect({ options, value, onChange, placeholder = 'Buscar...', required, className = '', minChars = 2, ariaLabel }: SearchableSelectProps) {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedLabel = options.find(o => o.value === value)?.label || '';

  const filtered = search.length >= minChars
    ? options.filter(o => {
        const q = search.toLowerCase();
        return o.label.toLowerCase().includes(q) || (o.sublabel && o.sublabel.toLowerCase().includes(q));
      })
    : [];

  const updatePosition = useCallback(() => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || rect.bottom <= 0 || rect.top >= window.innerHeight) {
      setDropdownPos(null);
      return;
    }
    const top = rect.bottom + 4;
    setDropdownPos(previous => previous?.top === top && previous.left === rect.left && previous.width === rect.width
      ? previous
      : { top, left: rect.left, width: rect.width });
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        const dropdown = document.getElementById('ss-dropdown');
        if (dropdown && dropdown.contains(e.target as Node)) return;
        setIsOpen(false);
        if (!value) setSearch('');
        else setSearch(selectedLabel);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [value, selectedLabel]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    // The panel is rendered in a portal, so track scrolling of any ancestor of the input.
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target === window || target === document || (target instanceof Element && target.contains(inputRef.current))) {
        updatePosition();
      }
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition]);

  const handleFocus = () => {
    setIsOpen(true);
    setSearch('');
    updatePosition();
  };

  const handleSelect = (optionValue: string, label: string) => {
    onChange(optionValue);
    setSearch(label);
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setSearch('');
    inputRef.current?.focus();
  };

  const dropdown = isOpen && dropdownPos ? createPortal(
    <div
      id="ss-dropdown"
      style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, zIndex: 9999 }}
      className="bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto"
    >
      {search.length < minChars ? (
        <div className="px-3 py-2 text-xs text-gray-400">Escribe al menos {minChars} caracter{minChars > 1 ? 'es' : ''}...</div>
      ) : filtered.length === 0 ? (
        <div className="px-3 py-2 text-xs text-gray-400">Sin resultados</div>
      ) : (
        filtered.map(o => (
          <button
            key={o.value}
            type="button"
            onMouseDown={(e) => { e.preventDefault(); handleSelect(o.value, o.label); }}
            className={`w-full text-left px-3 py-2 text-sm hover:bg-primary-50 ${o.value === value ? 'bg-primary-50 font-medium' : ''}`}
          >
            <div>{o.label}</div>
            {o.sublabel && <div className="text-xs text-gray-400 mt-0.5">{o.sublabel}</div>}
          </button>
        ))
      )}
    </div>,
    document.body,
  ) : null;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={isOpen ? search : selectedLabel}
          onChange={(e) => { setSearch(e.target.value); setIsOpen(true); if (!e.target.value) onChange(''); }}
          onFocus={handleFocus}
          onKeyDown={(e) => { if (e.key === 'Escape' && isOpen) { e.preventDefault(); e.stopPropagation(); setIsOpen(false); } }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={`w-full px-2 py-1.5 border rounded text-sm bg-white pr-7 ${className}`}
          required={required}
          autoComplete="off"
        />
        {value && (
          <button type="button" onClick={handleClear} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs leading-none">&times;</button>
        )}
      </div>
      {dropdown}
    </div>
  );
}

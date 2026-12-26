import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import { useDropdownPosition } from '../../../shared/hooks/useDropdownPosition';
import type { Supplier } from '../../../shared/types';
import { useSuppliers } from '../hooks/useSuppliers';

interface SupplierNameInputProps {
  value: string;
  linked: boolean;
  lookupPending: boolean;
  onChange: (value: string) => void;
  onSelect: (supplier: Supplier) => void;
}

export function SupplierNameInput({ value, linked, lookupPending, onChange, onSelect }: SupplierNameInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const anchor = useRef<HTMLInputElement>(null);
  const readOnly = linked || lookupPending;
  const term = value.trim();
  const query = useDebounce(term, 250);
  const expanded = open && !readOnly && term.length >= 2;
  const position = useDropdownPosition(anchor, expanded);
  const ready = expanded && query === term;
  const matches = useSuppliers({ search: query, limit: 10 }, ready);
  const suppliers = ready ? matches.data?.data ?? [] : [];
  const active = suppliers[highlight];
  const activeId = active ? `${listId}-${active.id}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const close = () => {
    setOpen(false);
    setHighlight(-1);
  };

  const choose = (supplier: Supplier) => {
    onSelect(supplier);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (readOnly || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' && term.length >= 2) {
      event.preventDefault();
      setOpen(true);
      setHighlight(index => Math.min(index + 1, suppliers.length - 1));
    } else if (event.key === 'ArrowUp' && expanded && suppliers.length) {
      event.preventDefault();
      setHighlight(index => index <= 0 ? suppliers.length - 1 : index - 1);
    } else if (event.key === 'Enter' && expanded) {
      event.preventDefault();
      if (active) choose(active);
      else close();
    }
  };

  return (
    <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-auto lg:basis-full xl:basis-auto">
      <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        ref={anchor}
        type="text"
        role="combobox"
        aria-label="Nombre del proveedor"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={position ? listId : undefined}
        aria-activedescendant={position ? activeId : undefined}
        autoComplete="off"
        placeholder="Buscar por nombre"
        value={value}
        onChange={event => { onChange(event.target.value); setOpen(true); setHighlight(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
        readOnly={readOnly}
        required
        className={`dropdown-trigger w-full pl-9 ${linked ? 'border-primary-300 bg-primary-50' : ''}`}
      />
      {position && createPortal(
        <div className="dropdown-panel" style={position}>
          <div id={listId} role="listbox" aria-label="Proveedores registrados">
            {suppliers.map((supplier, index) => (
              <button
                key={supplier.id}
                id={`${listId}-${supplier.id}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === highlight}
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(supplier)}
                className="dropdown-option block break-words"
              >
                <span className="block font-medium text-gray-800">{supplier.businessName}</span>
                <span className="block text-xs text-gray-600">RUC {supplier.ruc}</span>
              </button>
            ))}
          </div>
          {suppliers.length === 0 && (
            <p role="status" className="px-3 py-2 text-xs text-gray-600">
              {!ready || matches.isFetching ? 'Buscando proveedores…'
                : matches.isError ? 'No se pudo buscar. Puedes escribir el nombre o buscar por RUC.'
                  : 'Sin coincidencias. Puedes escribir el nombre o buscar por RUC.'}
            </p>
          )}
        </div>, document.body,
      )}
    </div>
  );
}

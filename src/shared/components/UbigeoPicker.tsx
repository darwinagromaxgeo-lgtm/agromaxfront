import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';

/** [code, departamento, provincia, distrito] from the INEI district catalog used by SUNAT. */
export type UbigeoRow = [string, string, string, string];

let catalog: Promise<UbigeoRow[]> | null = null;
export function loadUbigeos(): Promise<UbigeoRow[]> {
  catalog ??= import('../data/ubigeos.json').then(module => module.default as UbigeoRow[]);
  return catalog;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const ubigeoLabel = (row: UbigeoRow) => `${row[3]} · ${row[2]} · ${row[1]}`;

export function useUbigeos() {
  const [rows, setRows] = useState<UbigeoRow[]>([]);
  useEffect(() => { let alive = true; loadUbigeos().then(data => { if (alive) setRows(data); }); return () => { alive = false; }; }, []);
  return rows;
}

interface Props {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

/** Search a district by name ("Ascope") or by its 6-digit code. */
export function UbigeoPicker({ id, value, onChange, required, placeholder = 'Busca el distrito o escribe el código', className = '' }: Props) {
  const rows = useUbigeos();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => rows.find(row => row[0] === value), [rows, value]);

  const matches = useMemo(() => {
    const text = normalize(query);
    if (!text) return [];
    if (/^\d+$/.test(text)) return rows.filter(row => row[0].startsWith(text)).slice(0, 12);
    const words = text.split(' ');
    const scored: { row: UbigeoRow; score: number }[] = [];
    for (const row of rows) {
      const district = row[3], haystack = `${row[3]} ${row[2]} ${row[1]}`;
      if (!words.every(word => haystack.includes(word))) continue;
      scored.push({ row, score: district === text ? 0 : district.startsWith(text) ? 1 : district.includes(text) ? 2 : 3 });
    }
    return scored.sort((a, b) => a.score - b.score || a.row[3].localeCompare(b.row[3])).slice(0, 12).map(item => item.row);
  }, [rows, query]);

  useEffect(() => {
    const close = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const choose = (row: UbigeoRow) => { onChange(row[0]); setQuery(''); setOpen(false); };

  if (value && !open) {
    return <div className={`flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm ${className}`}>
      <MapPin size={14} className="shrink-0 text-primary-600" />
      <button type="button" id={id} onClick={() => { setQuery(''); setOpen(true); }} className="min-w-0 flex-1 truncate text-left" title="Cambiar distrito">
        {selected ? <><span className="font-medium text-gray-900">{ubigeoLabel(selected)}</span> <span className="font-mono text-xs text-gray-500">{value}</span></> : <span className="font-mono">{value} <span className="font-sans text-xs text-amber-700">(código no encontrado en el catálogo)</span></span>}
      </button>
      <button type="button" onClick={() => onChange('')} title="Quitar distrito" className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><X size={14} /></button>
    </div>;
  }

  return <div ref={box} className={`relative ${className}`}>
    <input
      id={id}
      autoFocus={open}
      role="combobox"
      aria-expanded={open && matches.length > 0}
      aria-controls={listId}
      aria-autocomplete="list"
      autoComplete="off"
      required={required && !value}
      placeholder={rows.length ? placeholder : 'Cargando distritos…'}
      value={query}
      onFocus={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); const code = event.target.value.trim(); if (/^\d{6}$/.test(code) && rows.some(row => row[0] === code)) onChange(code); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => Math.min(index + 1, matches.length - 1)); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
        else if (event.key === 'Enter' && open && matches[active]) { event.preventDefault(); choose(matches[active]); }
        else if (event.key === 'Escape') setOpen(false);
      }}
      onBlur={() => { if (!query && value) setTimeout(() => setOpen(false), 150); }}
      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:ring-2 focus:ring-primary-200"
    />
    {open && matches.length > 0 && <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
      {matches.map((row, index) => <li key={row[0]} role="option" aria-selected={index === active}
        onMouseDown={event => { event.preventDefault(); choose(row); }} onMouseEnter={() => setActive(index)}
        className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${index === active ? 'bg-primary-50' : ''}`}>
        <span className="min-w-0"><span className="font-medium text-gray-900">{row[3]}</span> <span className="text-xs text-gray-500">{row[2]} · {row[1]}</span></span>
        <span className="font-mono text-xs text-gray-500">{row[0]}</span>
      </li>)}
    </ul>}
    {open && normalize(query).length > 1 && rows.length > 0 && matches.length === 0 && <p className="absolute z-30 mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-500 shadow-lg">No se encontró ese distrito.</p>}
  </div>;
}

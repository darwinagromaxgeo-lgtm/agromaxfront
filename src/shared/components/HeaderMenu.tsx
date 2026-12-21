import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** Round button on the green top bar that opens a small panel below it. Closes on outside click, Escape and navigation. */
export function HeaderMenu({ label, active = false, button, buttonClassName = '', children }: {
  label: string;
  active?: boolean;
  button: ReactNode;
  buttonClassName?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onMouseDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button ref={buttonRef} type="button" onClick={() => setOpen(v => !v)} aria-label={label} title={label} aria-expanded={open}
        className={`flex h-10 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
          active || open ? 'border-white bg-white text-primary-700' : 'border-white/20 bg-white/15 text-white hover:bg-white/25'
        } ${buttonClassName}`}>
        {button}
      </button>
      {open && (
        <div role="region" aria-label={label}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-gray-100 bg-white shadow-card-hover">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

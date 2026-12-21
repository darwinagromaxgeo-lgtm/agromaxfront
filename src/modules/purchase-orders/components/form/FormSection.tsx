import type { ElementType, ReactNode } from 'react';

export const inputClass = 'mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:bg-gray-50 disabled:text-gray-500';
export const labelClass = 'block text-xs font-medium text-gray-600';

export function FormSection({ title, description, icon: Icon, children, aside }: { title: string; description?: string; icon: ElementType; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-gray-100 bg-gray-50/60 px-4 py-3">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700"><Icon size={16} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-gray-800">{title}</h2>
          {description && <p className="text-xs text-gray-500">{description}</p>}
        </div>
        {aside}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** Two or three mutually exclusive options shown as buttons. */
export function SegmentedChoice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-1 flex gap-2">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
          className={`flex-1 rounded-lg border-2 py-2 text-sm font-medium transition ${value === option.value ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

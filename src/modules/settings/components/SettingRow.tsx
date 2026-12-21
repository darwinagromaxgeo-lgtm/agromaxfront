import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** One line of settings: icon, title and description on the left, the control on the right. */
export function SettingRow({ icon: Icon, title, description, control, footer }: {
  icon: LucideIcon; title: string; description: string; control: ReactNode; footer?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500"><Icon size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-gray-800">{title}</div>
            <div className="text-xs text-gray-500">{description}</div>
          </div>
        </div>
        <div className="md:shrink-0">{control}</div>
      </div>
      {footer && <div className="mt-3">{footer}</div>}
    </div>
  );
}

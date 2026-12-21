import { Check, X } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { roleLabel } from '../../../shared/utils/accessPolicy';
import { ROLE_LOOK, RoleChip } from './userRoles';

/** What each profile can do, in plain words. */
export function RolesGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal isOpen={open} onClose={onClose} title="Qué puede hacer cada rol" size="lg"
      description="Al vendedor le puedes activar o quitar permisos con el botón del escudo en su fila.">
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(ROLE_LOOK).map(([role, look]) => (
          <section key={role} aria-label={roleLabel(role)} className="rounded-xl border border-gray-200 p-4">
            <RoleChip role={role} />
            <p className="mt-2 text-sm text-gray-700">{look.summary}</p>
            <ul className="mt-3 space-y-1.5 text-xs">
              {look.can.map((item) => <li key={item} className="flex gap-2 text-gray-700"><Check size={14} className="mt-0.5 shrink-0 text-primary-600" aria-hidden="true" />{item}</li>)}
              {look.cannot.map((item) => <li key={item} className="flex gap-2 text-gray-500"><X size={14} className="mt-0.5 shrink-0 text-gray-400" aria-hidden="true" />{item}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}

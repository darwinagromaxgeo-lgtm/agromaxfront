import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDialogBehavior } from '../hooks/useDialogBehavior';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'default' | 'lg' | 'xl' | '2xl';
  description?: React.ReactNode;
  /** Actions kept visible below the scrolling body (e.g. Cancelar / Guardar). */
  footer?: React.ReactNode;
  closeDisabled?: boolean;
}

const SIZE_CLASS = { default: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl', '2xl': 'sm:max-w-6xl' } as const;

export function Modal({ isOpen, onClose, title, children, size = 'default', description, footer, closeDisabled = false }: ModalProps) {
  const titleId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);
  const requestClose = () => { if (!closeDisabled) onClose(); };
  useDialogBehavior(isOpen, panelRef, { onEscape: requestClose });
  if (!isOpen) return null;
  // Short dialogs open as a bottom sheet on phones; larger ones take the full screen.
  const mobileShape = size === 'default' ? 'modal-sheet' : 'modal-fullscreen';
  const content = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" onClick={requestClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`modal-panel ${mobileShape} relative flex w-full flex-col overflow-hidden bg-white shadow-card-hover focus:outline-none ${SIZE_CLASS[size]}`}
      >
        <div className="flex flex-shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0"><h2 id={titleId} className="text-lg font-semibold text-gray-800">{title}</h2>{description}</div>
          <button
            type="button"
            aria-label="Cerrar"
            disabled={closeDisabled}
            onClick={onClose}
            className="-mr-1.5 flex-shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">{children}</div>
        {footer && <div className="modal-footer flex-shrink-0 border-t border-gray-100 bg-white px-4 pt-3 sm:px-6 sm:py-4">{footer}</div>}
      </div>
    </div>
  );
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}

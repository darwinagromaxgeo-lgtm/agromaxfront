import { useEffect } from 'react';

export const DEFAULT_UNSAVED_MESSAGE = 'Tienes cambios sin guardar que se perderán.';

const registry = new Map<symbol, string>();
let bypassUnload = false;

const onBeforeUnload = (event: BeforeUnloadEvent) => {
  if (bypassUnload || registry.size === 0) return;
  event.preventDefault();
  event.returnValue = '';
};

function syncUnloadListener() {
  if (typeof window === 'undefined') return;
  window.removeEventListener('beforeunload', onBeforeUnload);
  if (registry.size > 0) window.addEventListener('beforeunload', onBeforeUnload);
}

/**
 * Registers the calling screen as having unsaved work while `isDirty` is true.
 * Branch switching, logout and page reloads ask for confirmation before discarding it.
 */
export function useUnsavedChanges(isDirty: boolean, message: string = DEFAULT_UNSAVED_MESSAGE): void {
  useEffect(() => {
    if (!isDirty) return;
    const key = Symbol('unsaved-changes');
    registry.set(key, message);
    syncUnloadListener();
    return () => { registry.delete(key); syncUnloadListener(); };
  }, [isDirty, message]);
}

export function hasUnsavedChanges(): boolean {
  return registry.size > 0;
}

export function unsavedChangesMessages(): string[] {
  return [...new Set(registry.values())];
}

/**
 * Returns true when it is safe to continue: there is no unsaved work or the user accepted discarding it.
 * `action` describes what is about to happen, e.g. "cambiar de sucursal".
 */
export function confirmDiscardChanges(action = 'continuar'): boolean {
  if (registry.size === 0 || typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  const accepted = window.confirm(`${unsavedChangesMessages().join('\n')}\n\n¿Deseas ${action} y descartar los cambios?`);
  if (accepted) bypassUnload = true;
  return accepted;
}

/** Allows a deliberate reload (already confirmed) without the browser's leave-page prompt. */
export function allowNextUnload(): void {
  bypassUnload = true;
}

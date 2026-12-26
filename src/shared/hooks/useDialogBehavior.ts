import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]):not([aria-hidden="true"]), textarea:not([disabled]), iframe, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
const stack: symbol[] = [];
let locks = 0;
let previousOverflow = '';

function focusables(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(element => element.offsetParent !== null || element === document.activeElement);
}

interface DialogBehaviorOptions {
  /** Called on Escape when this dialog is the top-most one. */
  onEscape?: () => void;
  /** Focus the first form field instead of the container (skipped on touch screens to avoid opening the keyboard). */
  focusFirstField?: boolean;
  lockScroll?: boolean;
}

/**
 * Accessible dialog behaviour: Escape, focus moved inside and returned on close, Tab trapped, background scroll locked.
 * Stacked dialogs only react while they are on top.
 */
export function useDialogBehavior(open: boolean, containerRef: RefObject<HTMLElement>, { onEscape, focusFirstField = true, lockScroll = true }: DialogBehaviorOptions = {}): void {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const key = Symbol('dialog');
    stack.push(key);
    const returnTo = document.activeElement as HTMLElement | null;
    const container = containerRef.current;
    if (container && !container.contains(document.activeElement)) {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const field = focusFirstField && !coarse ? container.querySelector<HTMLElement>('input:not([disabled]):not([type="hidden"]), select:not([disabled]):not([aria-hidden="true"]), textarea:not([disabled]), button[role="combobox"]:not([disabled])') : null;
      (field || container).focus({ preventScroll: true });
    }
    if (lockScroll) {
      if (locks === 0) { previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
      locks += 1;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (stack[stack.length - 1] !== key || event.defaultPrevented) return;
      const current = containerRef.current;
      if (event.key === 'Escape') {
        if (escapeRef.current) { event.preventDefault(); escapeRef.current(); }
        return;
      }
      if (event.key !== 'Tab' || !current) return;
      const items = focusables(current);
      if (items.length === 0) { event.preventDefault(); current.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (active === first || !current.contains(active))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !current.contains(active))) { event.preventDefault(); first.focus(); }
    };
    // Window listener: handlers inside the dialog (dropdowns, nested previews) can preventDefault first.
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const index = stack.indexOf(key);
      if (index >= 0) stack.splice(index, 1);
      if (lockScroll) {
        locks = Math.max(0, locks - 1);
        if (locks === 0) document.body.style.overflow = previousOverflow;
      }
      if (returnTo && returnTo.isConnected && typeof returnTo.focus === 'function') returnTo.focus({ preventScroll: true });
    };
  }, [open, containerRef, focusFirstField, lockScroll]);
}

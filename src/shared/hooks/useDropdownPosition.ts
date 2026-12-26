import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

const MAX_HEIGHT = 256;
const GAP = 6;
const EDGE = 8;

/** Anchor a portal to its field even inside scrolling tables and dialogs. */
export function useDropdownPosition(anchor: RefObject<HTMLElement>, open: boolean) {
  const [position, setPosition] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const element = anchor.current;
    const viewport = window.visualViewport;
    let visible = true;
    const update = () => {
      const rect = element.getBoundingClientRect();
      const leftEdge = (viewport?.offsetLeft ?? 0) + EDGE;
      const topEdge = (viewport?.offsetTop ?? 0) + EDGE;
      const rightEdge = leftEdge + (viewport?.width ?? document.documentElement.clientWidth) - 2 * EDGE;
      const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 2 * EDGE;
      if (!visible || !rect.width || rect.bottom <= topEdge || rect.top >= bottomEdge) {
        setPosition(null);
        return;
      }
      const width = Math.min(Math.max(rect.width, 160), rightEdge - leftEdge);
      const left = Math.max(leftEdge, Math.min(rect.left, rightEdge - width));
      const above = rect.top - GAP - topEdge;
      const below = bottomEdge - rect.bottom - GAP;
      const upward = below < MAX_HEIGHT && above > below;
      setPosition({
        position: 'fixed', left, width, zIndex: 9999,
        maxHeight: Math.max(0, Math.min(MAX_HEIGHT, upward ? above : below)),
        top: upward ? rect.top - GAP : rect.bottom + GAP,
        transform: upward ? 'translateY(-100%)' : undefined,
      });
    };

    const onScroll = (event: Event) => {
      const target = event.target;
      if (target === window || target === document || (target instanceof Element && target.contains(element))) update();
    };
    update();
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    resize?.observe(element);
    const intersection = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    intersection?.observe(element);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      resize?.disconnect();
      intersection?.disconnect();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, [anchor, open]);

  return open ? position : null;
}

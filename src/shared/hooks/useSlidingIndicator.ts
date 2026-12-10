import { useLayoutEffect, useState, type RefObject } from 'react';

export interface IndicatorRect {
  left: number;
  width: number;
  ready: boolean;
}

/**
 * Mede o elemento `[data-active="true"]` dentro de um trilho de abas ou pills
 * para posicionar um indicador deslizante contínuo em CSS (compositor-friendly).
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string
): IndicatorRect {
  const [rect, setRect] = useState<IndicatorRect>({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const measure = () => {
      const activeEl = container.querySelector<HTMLElement>('[data-active="true"]');
      if (!activeEl) {
        setRect((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const nextLeft = activeEl.offsetLeft;
      const nextWidth = activeEl.offsetWidth;
      setRect((prev) =>
        prev.ready && prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth, ready: true }
      );
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    const activeEl = container.querySelector<HTMLElement>('[data-active="true"]');
    if (activeEl) observer.observe(activeEl);

    return () => observer.disconnect();
  }, [containerRef, activeKey]);

  return rect;
}

import { useEffect, useState } from 'react';

/**
 * Mantém o elemento montado durante a janela de transição de saída para permitir
 * animações CSS interrompíveis (entrada via @starting-style e saída via data-state).
 */
export function usePresence(open: boolean, exitMs = 180) {
  const [keptOpen, setKeptOpen] = useState(open);

  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => setKeptOpen(true));
      return () => cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(() => setKeptOpen(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, exitMs]);

  return {
    present: open || keptOpen,
    state: (open ? 'open' : 'closed') as 'open' | 'closed',
  };
}

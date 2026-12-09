import { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/settingsStore.js';

/**
 * Returns true if user prefers reduced motion OR Pit Wall Calm Mode is active.
 */
export function useReducedMotion() {
  const calmMode = useSettingsStore((s) => s.calmMode);
  const [osReduced, setOsReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setOsReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return calmMode || osReduced;
}

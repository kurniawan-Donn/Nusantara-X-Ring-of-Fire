import { useEffect, useState } from 'react';
import { toastRemainingMs } from './toastTiming';

/** True while a notice (id = Date.now() when it arrived) is within its display time. */
export function useToastVisible(id: number | null, durationMs: number): boolean {
  // An already expired notice stays hidden from the first render of a remounted toast.
  const [hiddenId, setHiddenId] = useState<number | null>(() => (id !== null && toastRemainingMs(id, durationMs, Date.now()) === 0 ? id : null));
  useEffect(() => {
    if (id === null) return;
    const timer = setTimeout(() => setHiddenId(id), toastRemainingMs(id, durationMs, Date.now()));
    return () => clearTimeout(timer);
  }, [id, durationMs]);
  return id !== null && hiddenId !== id;
}

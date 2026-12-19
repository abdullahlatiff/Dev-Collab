import { useEffect, useRef } from 'react';

// Calls fn now and then every `ms`. Pauses while the tab is hidden to save requests.
// Pass ms = null to stop.
export default function usePolling(fn, ms) {
  const saved = useRef(fn);
  saved.current = fn;

  useEffect(() => {
    if (!ms) return undefined;
    let timer;
    let stopped = false;

    const tick = async () => {
      if (!document.hidden) {
        try {
          await saved.current();
        } catch {
          // a failed poll just waits for the next one
        }
      }
      if (!stopped) timer = setTimeout(tick, ms);
    };
    tick();

    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms]);
}

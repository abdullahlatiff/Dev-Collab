import { useCallback, useEffect, useRef, useState } from 'react';
import { currentSession, isFresh, load, peek, remember } from '../lib/cache';

// small helper for "load this on mount": const { data, loading, error, reload, setData } = useFetch('/x')
// A page seen before shows its last copy straight away and updates quietly. `loading` is only true
// when there is nothing to show yet.
//   fresh         never show a remembered copy (forms and checkout)
//   keepPrevious  keep the old results on screen while new filters load, `updating` is true meanwhile
//   keep          remember local changes (likes, loaded pages) when leaving
//   merge         (shown, fresh) => data, for lists that can be longer than one answer
export default function useFetch(url, deps = [], { fresh = false, keepPrevious = false, keep = false, merge } = {}) {
  const begin = () => ({ url, data: url && !fresh ? peek(url) : null, previous: null, error: null, session: currentSession() });
  const [stored, setState] = useState(begin);
  let state = stored;
  if (stored.url !== url) {
    state = begin();
    if (keepPrevious && !state.data) state.previous = stored.data || stored.previous;
    setState(state);
  }

  const mergeRef = useRef(merge);
  const shown = useRef(state);
  const started = useRef(null);
  useEffect(() => {
    mergeRef.current = merge;
    shown.current = state;
  });

  const reload = useCallback(async () => {
    if (!url) return;
    setState((s) => (s.url === url && s.error ? { ...s, error: null } : s));
    try {
      const data = await load(url);
      setState((s) => {
        if (s.url !== url) return s;
        return { url, data: s.data && mergeRef.current ? mergeRef.current(s.data, data) : data, previous: null, error: null, session: currentSession() };
      });
    } catch (error) {
      // no longer allowed or gone: stop showing it. A dropped connection keeps the last copy on screen.
      const gone = [401, 403, 404].includes(error.status);
      setState((s) => (s.url !== url || (s.data && !gone) ? s : { ...s, data: null, previous: null, error }));
    }
  }, [url]);

  useEffect(() => {
    const first = started.current !== url;
    started.current = url;
    if (first && url && !fresh && isFresh(url)) return;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ...deps]);

  useEffect(
    () => () => {
      const last = shown.current;
      if (keep && last.url) remember(last.url, last.data, last.session);
    },
    [url, keep]
  );

  const setData = useCallback((next) => {
    setState((s) => {
      if (typeof next === 'function' && !s.data) return s;
      return { ...s, data: typeof next === 'function' ? next(s.data) : next };
    });
  }, []);

  const data = state.data || state.previous;
  return { data, setData, loading: !!url && !data && !state.error, updating: !state.data && !!state.previous, error: state.error, reload };
}

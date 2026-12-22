import { useCallback, useEffect, useState } from 'react';
import http from '../services/api';

/** GET helper with loading and error states. Stale responses are ignored. */
export default function useFetch(url) {
  const [state, setState] = useState({ url: null, data: null, error: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    if (!url) return undefined;
    http.get(url).then((data) => live && setState({ url, data, error: '' }))
      .catch((e) => live && setState({ url, data: null, error: e.message }));
    return () => { live = false; };
  }, [url, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : '', loading: Boolean(url) && !current, reload };
}

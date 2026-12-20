import { useCallback, useEffect, useRef, useState } from "react";

// Loads data for `key` and keeps loading, success and error apart (UI-10).
// - A response for an older key, or after unmount, is ignored.
// - A failed reload of the same key keeps the data already shown.
// - Nothing is retried automatically; `reload` is the only repeat, and it only reads.
// `load(isCurrent)` returns a promise; a stale request is left to finish and its answer is
// dropped. `isCurrent()` lets `load` skip its own side effects then. A null key loads nothing.
//
// With `keepPrevious` the old data stays on screen while the next key is loading (lists with
// filters and search). Such data is `stale`: show it, but do not let anybody act on it.
//
// A successful change outranks every read that started before it: the answer of such a read,
// good or failed, is dropped, so it cannot bring the old state back.
//
// After a successful change call `mutate(patch)`: the data is patched at once (a handled
// record must not stay actionable) and then read again. `saved` stays true until that read
// succeeds, so a failed refresh is not reported as a failed change. Pass `everywhere` when
// the patch is right for the data of any key, such as removing a row by id. `setData(fresh)` is for
// an action that returns the whole object; it reads again only if it had to drop a read.
export default function useLoad(load, key, { keepPrevious = false } = {}) {
  const [state, setState] = useState({ key: null, data: null, errorKey: null, error: null, savedKey: null });
  const [revision, setRevision] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const keyRef = useRef(key);
  keyRef.current = key;
  const dropRead = useRef(null); // drops the answer of the read now on its way

  useEffect(() => {
    if (key === null) return undefined;
    let current = true;
    const drop = () => {
      current = false;
      if (dropRead.current === drop) dropRead.current = null;
    };
    dropRead.current = drop;
    setState((previous) => ({ ...previous, errorKey: null, error: null }));
    loadRef.current(() => current).then(
      (data) => {
        if (!current) return;
        drop();
        setState({ key, data, errorKey: null, error: null, savedKey: null });
      },
      (error) => {
        if (!current) return;
        drop();
        setState((previous) => ({
          ...previous,
          key,
          data: previous.key === key ? previous.data : null,
          errorKey: key,
          error,
        }));
      },
    );
    return drop;
  }, [key, revision]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  // Ignored if the page has moved on to another key meanwhile.
  const setData = useCallback(
    (data) => {
      if (keyRef.current !== key) return;
      // The dropped read may have carried something else that changed, so it is made again.
      const dropped = dropRead.current !== null;
      dropRead.current?.();
      setState({ key, data, errorKey: null, error: null, savedKey: dropped ? key : null });
      if (dropped) setRevision((value) => value + 1);
    },
    [key],
  );

  // By default `patch` is applied only to the data of the key the change was made on.
  const mutate = useCallback(
    (patch, { everywhere = false } = {}) => {
      const changed = everywhere ? keyRef.current : key;
      // At once, not at the next render: the old read may answer in between.
      dropRead.current?.();
      setState((current) => ({
        ...current,
        savedKey: changed,
        data: (everywhere || current.key === key) && current.data !== null ? patch(current.data) : current.data,
      }));
      setRevision((value) => value + 1);
    },
    [key],
  );

  const usable = key !== null && (state.key === key || keepPrevious);
  const data = usable ? state.data : null;
  return {
    data,
    stale: data !== null && state.key !== key,
    error: key !== null && state.errorKey === key ? state.error : null,
    saved: key !== null && state.savedKey === key,
    reload,
    setData,
    mutate,
  };
}

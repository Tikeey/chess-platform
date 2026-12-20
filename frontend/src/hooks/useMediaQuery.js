import { useCallback, useSyncExternalStore } from "react";

export default function useMediaQuery(query) {
  const subscribe = useCallback(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  // Server rendering (the unit tests) has no window: the wide layout.
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

// Below this width the header folds into a menu and the puzzle page is one column.
export const COMPACT = "(max-width: 899px)";

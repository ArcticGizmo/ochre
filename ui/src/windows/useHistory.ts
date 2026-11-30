import { useCallback, useEffect, useRef, useState } from 'react';

/** Where a window is: the view, and what it shows there. */
export interface Place<T> {
  key: string;
  value: T;
  /** Showing nothing in particular yet (a list with nothing picked); the next place in the same view replaces it. */
  empty: boolean;
  /** Still exists; a place that's gone (a deleted task) is skipped. */
  alive: () => boolean;
}

const MAX = 100;

/**
 * A browser-like history of the places one window has been, kept in the page so every window has its own and
 * none survives a restart. Any change of place is a step, except arriving at a place by going back or forward.
 */
export function useHistory<T>(place: Place<T>, apply: (value: T) => void) {
  const state = useRef<{ past: Place<T>[]; future: Place<T>[]; current: Place<T> | null; restoring: string | null }>({
    past: [],
    future: [],
    current: null,
    restoring: null,
  });
  const [, setVersion] = useState(0);
  const latest = useRef(place);
  latest.current = place;

  useEffect(() => {
    const h = state.current;
    const now = latest.current;
    if (h.current?.key === now.key) return;
    if (h.restoring === now.key) h.restoring = null;
    else {
      h.restoring = null;
      if (h.current && !h.current.empty) {
        h.past.push(h.current);
        if (h.past.length > MAX) h.past.shift();
      }
      h.future = [];
    }
    h.current = now;
    setVersion((v) => v + 1);
  }, [place.key]);

  const step = useCallback(
    (from: 'past' | 'future') => {
      const h = state.current;
      const to = from === 'past' ? 'future' : 'past';
      let target: Place<T> | undefined;
      while ((target = h[from].pop()) && !target.alive());
      if (!target) {
        setVersion((v) => v + 1);
        return;
      }
      if (h.current) h[to].push(h.current);
      h.restoring = target.key;
      apply(target.value);
    },
    [apply],
  );

  const h = state.current;
  const peek = (list: Place<T>[]) => [...list].reverse().find((p) => p.alive()) ?? null;
  return {
    back: () => step('past'),
    forward: () => step('future'),
    previous: peek(h.past),
    next: peek(h.future),
  };
}

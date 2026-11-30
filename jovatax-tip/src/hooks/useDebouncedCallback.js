// @ts-check
import { useEffect, useRef } from "react";

/** @param {() => void | Promise<void>} fn @param {any[]} deps @param {number} delayMs */
export function useDebouncedEffect(fn, deps, delayMs = 900) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    const t = setTimeout(() => {
      void fnRef.current();
    }, delayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

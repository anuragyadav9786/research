import { useEffect, useRef, useState } from "react";

/** The width an element has on the page, kept up to date. It is 0 until the
 * page is on screen, and a graph waits for it. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export const PLOT_HEIGHT = 380;
export const FOOT = 26;
export const AXIS_TEXT = "fill-slate-400 text-[13px]";
export const PLOT_FOCUS =
  "block cursor-pointer outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500";

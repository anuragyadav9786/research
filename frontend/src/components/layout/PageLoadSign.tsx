"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** A slow page that never arrives should not leave the sign on for good. */
const GIVE_UP_MS = 90_000;

type Load = { element: Element | null } | null;

/** Set by the sign once it is on the page. */
let show: (load: Load) => void = () => {};

function pageKey(url: URL | Location) {
  return `${url.pathname}?${new URLSearchParams(url.search)}`;
}

/** Shows that the page at `href` is on its way. Links and plain forms do this
 * by themselves; call it next to `router.push()`, with what was pressed. */
export function showPageLoad(href: string, element: Element | null = null) {
  const staying = pageKey(new URL(href, window.location.href)) === pageKey(window.location);
  // Picking the current page again calls off one that was on its way.
  show(staying ? null : { element });
}

/** The link a click will follow in this tab, if any. */
function followedLink(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  return link.origin === window.location.origin ? link : null;
}

/** From a click until the next page shows: a bar along the top, and a turning
 * ring on whatever was pressed. It listens to the whole page, so new links and
 * search forms are covered without doing anything. */
export function PageLoadSign() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [load, setLoad] = useState<Load>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => setLoad(null), [pathname, search]);

  useEffect(() => {
    show = setLoad;
    const stop = () => setLoad(null);
    const onClick = (e: MouseEvent) => {
      const link = followedLink(e);
      if (link) showPageLoad(link.href, link);
    };
    // A form that a script handles has cancelled the event by now.
    const onSubmit = (e: SubmitEvent) => {
      if (!e.defaultPrevented) setLoad({ element: e.submitter });
    };
    // iPhones only show a pressed colour on pages that listen for touches.
    const onTouch = () => {};
    window.addEventListener("click", onClick);
    window.addEventListener("submit", onSubmit);
    window.addEventListener("popstate", stop);
    // The Back button can bring a page back exactly as it was left.
    window.addEventListener("pageshow", stop);
    document.addEventListener("touchstart", onTouch, { passive: true });
    return () => {
      show = () => {};
      window.removeEventListener("click", onClick);
      window.removeEventListener("submit", onSubmit);
      window.removeEventListener("popstate", stop);
      window.removeEventListener("pageshow", stop);
      document.removeEventListener("touchstart", onTouch);
    };
  }, []);

  useEffect(() => {
    if (!load) return;
    const { element } = load;
    element?.setAttribute("data-page-loading", "");
    const timer = setTimeout(() => setLoad(null), GIVE_UP_MS);
    let frame = 0;
    // Stays on the pressed element while the visitor scrolls.
    const follow = () => {
      const box = element?.getBoundingClientRect();
      if (ring.current) {
        ring.current.hidden = !box?.width;
        if (box) ring.current.style.translate = `${box.left + box.width / 2}px ${box.top + box.height / 2}px`;
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      element?.removeAttribute("data-page-loading");
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [load]);

  return (
    <>
      <p role="status" className="sr-only">
        {load ? "Loading" : ""}
      </p>
      {load && (
        <div aria-hidden="true" className="page-load-sign">
          <div className="page-load-bar" />
          <div ref={ring} hidden className="page-load-ring">
            <span className="block size-5 animate-spin rounded-full border-[3px] border-slate-800 border-t-indigo-500" />
          </div>
        </div>
      )}
    </>
  );
}

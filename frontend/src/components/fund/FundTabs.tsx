"use client";

import { useEffect, useState } from "react";

export interface FundTab {
  id: string;
  label: string;
  content: React.ReactNode;
}

/** Tabs for the detailed fund view. A panel is first built when its tab is
 * opened (charts cannot measure themselves while hidden) and then kept, so
 * switching back does not reset it. The tab is kept in the address's #hash
 * so it can be linked to. */
export function FundTabs({ tabs }: { tabs: FundTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const [opened, setOpened] = useState([tabs[0].id]);

  function show(id: string) {
    setActive(id);
    setOpened((ids) => (ids.includes(id) ? ids : [...ids, id]));
  }

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!tabs.some((t) => t.id === id)) return;
    setActive(id);
    setOpened((ids) => (ids.includes(id) ? ids : [...ids, id]));
    // Only the address the page was opened with is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div role="tablist" aria-label="Fund research sections" className="flex gap-1 overflow-x-auto border-b border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => {
              show(tab.id);
              window.history.replaceState(null, "", `#${tab.id}`);
            }}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
              active === tab.id
                ? "border-indigo-500 font-semibold text-indigo-500"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={active !== tab.id}
          className="space-y-8 pt-8"
        >
          {opened.includes(tab.id) && tab.content}
        </div>
      ))}
    </div>
  );
}

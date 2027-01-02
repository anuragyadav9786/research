"use client";

import { useState } from "react";

import { Choices } from "./Choices";
import { GrowthGraph } from "./GrowthGraph";
import { MonthBars } from "./MonthBars";
import { CARD, type ReadyMix } from "./MixResult";

type View = "growth" | "months";

/** The money over time, or how the portfolio did in each month. */
export function MixGraph({ mix }: { mix: ReadyMix }) {
  const [view, setView] = useState<View>("growth");
  return (
    <section className={CARD}>
      <h2 className="mb-3 text-lg font-bold">{view === "growth" ? "How it grew" : "How each month went"}</h2>
      <Choices
        label="What the graph shows"
        value={view}
        onChange={setView}
        options={[
          { value: "growth", text: "Growth" },
          { value: "months", text: "Month by month" },
        ]}
      />
      {view === "growth" ? <GrowthGraph mix={mix} /> : <MonthBars mix={mix} />}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";

export interface InputRule {
  /** Name in the address, short and readable. */
  name: string;
  start: number;
  min: number;
  max: number;
  step: number;
}

/** Calculator inputs that a shared link can fill in. The page itself stays
 * the same for everyone, so the link's numbers are read once it has opened.
 * Anything out of range or not a number is ignored. */
export function useSharedInputs<K extends string>(rules: Record<K, InputRule>) {
  const [values, setValues] = useState(
    () => Object.fromEntries(Object.entries<InputRule>(rules).map(([key, rule]) => [key, rule.start])) as Record<K, number>,
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared: Partial<Record<K, number>> = {};
    for (const [key, rule] of Object.entries<InputRule>(rules)) {
      const text = params.get(rule.name);
      const value = Number(text);
      if (!text || !Number.isFinite(value) || value < rule.min || value > rule.max) continue;
      shared[key as K] = Math.round(value / rule.step) * rule.step;
    }
    if (Object.keys(shared).length > 0) setValues((now) => ({ ...now, ...shared }));
  }, [rules]);

  const set = (key: K) => (value: number) => setValues((now) => ({ ...now, [key]: value }));

  /** The "?" part that brings these numbers back. Unused options are left out. */
  const query = Object.entries<InputRule>(rules)
    .filter(([key, rule]) => values[key as K] !== rule.start || rule.start !== 0)
    .map(([key, rule]) => `${rule.name}=${values[key as K]}`)
    .join("&");

  return { values, set, query };
}

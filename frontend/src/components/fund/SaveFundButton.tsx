"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";

import { IconButton } from "@/components/fund/IconButton";
import { toggleSavedFund, useSavedFunds, type SavedFund } from "@/lib/savedFunds";

export function SaveFundButton({ fund }: { fund: SavedFund }) {
  const saved = useSavedFunds()?.some((f) => f.id === fund.id) ?? false;
  const [failed, setFailed] = useState(false);
  return (
    <IconButton
      icon={Bookmark}
      label="Save fund"
      aria-pressed={saved}
      filled={saved}
      note={failed ? "Your browser blocked saving" : null}
      onClick={() => setFailed(!toggleSavedFund(fund))}
    />
  );
}

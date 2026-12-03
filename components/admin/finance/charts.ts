"use client";

import dynamic from "next/dynamic";
import { createElement } from "react";
import { Shimmer } from "@/components/admin/finance/ui";

const loading = () => createElement(Shimmer, { className: "h-[260px] w-full" });

export const TrendChart = dynamic(() => import("@/components/admin/finance/FinanceCharts").then((m) => m.TrendChart), { ssr: false, loading });
export const SignedBars = dynamic(() => import("@/components/admin/finance/FinanceCharts").then((m) => m.SignedBars), { ssr: false, loading });

// Colours are duplicated here (not imported from FinanceCharts) so pages don't pull recharts into their chunk.
export const FIN_VIZ = {
  lime: "#2fb201",
  limeDeep: "#248900",
  teacher: "#2a78d6",
  platform: "#eb6834",
  reference: "#8a8d84",
  negative: "#c2402f",
};

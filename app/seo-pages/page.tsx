import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { userHasPermission } from "@/lib/auth/rbac";
import { SeoPagesExplorer } from "./SeoPagesExplorer";
import { buildSeoPagesData } from "./data";

// Internal SEO map of the whole site — team only, never indexed.
export const metadata: Metadata = {
  title: "SEO pages",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function SeoPagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/seo-pages");
  const [canCms, canAnalytics] = await Promise.all([
    userHasPermission(user, "cms.read"),
    userHasPermission(user, "analytics.read"),
  ]);
  if (!canCms && !canAnalytics) redirect("/");

  return <SeoPagesExplorer data={await buildSeoPagesData()} />;
}

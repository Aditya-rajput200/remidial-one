import { Badge } from "@/components/ui/Badge";
import { AI_BLOG_STATUS_META } from "@/lib/blog-ai/statusMeta";

export function AiBlogStatusBadge({ status }: { status: string }) {
  const meta = AI_BLOG_STATUS_META[status as keyof typeof AI_BLOG_STATUS_META] ?? {
    label: status,
    tone: "outline" as const,
  };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

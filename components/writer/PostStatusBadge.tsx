import { cn } from "@/lib/cn";

const STATUS: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "border border-border-strong text-muted" },
  IN_REVIEW: { label: "In review", className: "bg-amber-100 text-amber-800" },
  CHANGES_REQUESTED: { label: "Changes requested", className: "bg-error/10 text-error" },
  PUBLISHED: { label: "Published", className: "bg-lime-soft text-ink" },
};

export function PostStatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, className: "border border-border text-muted" };
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide", s.className)}>
      {s.label}
    </span>
  );
}

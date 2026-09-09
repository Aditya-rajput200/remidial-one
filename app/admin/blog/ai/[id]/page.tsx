import { notFound } from "next/navigation";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { AiBlogWizard } from "@/components/admin/blog-ai/AiBlogWizard";
import { DEFAULT_BUSINESS_PROFILE } from "@/lib/blog-ai/businessProfile";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { prisma } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth/session.server";
import { userHasPermission } from "@/lib/auth/rbac";

export const metadata = { title: "AI blog draft" };

export default async function AiBlogDraftPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;

  const user = await getCurrentUser();
  if (!user || !(await userHasPermission(user, "cms.read"))) notFound();

  const row = await prisma.aiBlogDraft.findUnique({ where: { id } });
  if (!row) notFound();

  const draft = serializeDraft(row);

  return (
    <div>
      <PageHeader
        title={draft.title || draft.topic}
        description={
          draft.status === "PUBLISHED"
            ? "Edit the wording, title, or meta and push the changes to the live post."
            : "Review this AI-generated post through the pipeline."
        }
        action={
          <Button href="/admin/blog/ai" variant="secondary-outline" size="sm">
            All drafts
          </Button>
        }
      />
      <AiBlogWizard defaultBusinessContext={DEFAULT_BUSINESS_PROFILE} initialDraft={draft} />
    </div>
  );
}

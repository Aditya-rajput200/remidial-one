import { PageHeader } from "@/components/dashboard/PageHeader";
import { AiBlogWizard } from "@/components/admin/blog-ai/AiBlogWizard";
import { DEFAULT_BUSINESS_PROFILE } from "@/lib/blog-ai/businessProfile";

export const metadata = { title: "New AI blog post" };

export default function NewAiBlogPostPage() {
  return (
    <div>
      <PageHeader
        title="New AI blog post"
        description="Outline, draft, and QA-review a post before it goes live. Three AI passes, one human check."
      />
      <AiBlogWizard defaultBusinessContext={DEFAULT_BUSINESS_PROFILE} />
    </div>
  );
}

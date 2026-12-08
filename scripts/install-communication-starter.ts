// Installs the starter communication library (lib/communication/starterLibrary.ts)
// into the database: email templates (ACTIVE), WhatsApp templates (DRAFT) and
// automation flows (DRAFT). Same code path as the "Install starter library"
// button on /admin/communication/templates.
//
//   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/install-communication-starter.ts          # dry run
//   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/install-communication-starter.ts --apply  # write
//
// Never overwrites: anything whose name already exists is skipped.
import "dotenv/config";
import { prisma } from "@/lib/db/prisma";
import { STARTER_AUTOMATIONS, STARTER_EMAIL_TEMPLATES, STARTER_WHATSAPP_TEMPLATES } from "@/lib/communication/starterLibrary";
import { installStarterLibrary } from "@/lib/communication/starterLibrary.server";

async function main() {
  const apply = process.argv.includes("--apply");
  const [email, wa, auto] = await Promise.all([
    prisma.emailTemplate.findMany({ select: { name: true } }),
    prisma.whatsAppTemplate.findMany({ select: { name: true } }),
    prisma.emailAutomation.findMany({ select: { name: true } }),
  ]);
  const missing = (have: { name: string }[], want: { name: string }[]) => {
    const set = new Set(have.map((x) => x.name));
    return want.filter((w) => !set.has(w.name)).map((w) => w.name);
  };
  const plan = {
    emailTemplates: missing(email, STARTER_EMAIL_TEMPLATES),
    whatsappTemplates: missing(wa, STARTER_WHATSAPP_TEMPLATES),
    automations: missing(auto, STARTER_AUTOMATIONS),
  };
  console.log("To create:", JSON.stringify(plan, null, 2));
  if (!apply) {
    console.log("Dry run. Re-run with --apply to write.");
    return;
  }
  const admin = await prisma.user.findFirst({ where: { role: { in: ["SUPER_ADMIN", "ADMIN"] as never } }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!admin) throw new Error("No admin user found to record as the author.");
  const result = await installStarterLibrary(admin.id);
  console.log(
    JSON.stringify(
      {
        emailTemplates: result.emailTemplates.created.length,
        whatsappTemplates: result.whatsappTemplates.created.length,
        automations: result.automations.created.length,
        problems: result.problems,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

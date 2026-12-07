import { z } from "zod";

const filterRule = z.object({
  field: z.string().min(1).max(60),
  op: z.string().min(1).max(40),
  value: z.union([z.string().max(500), z.number(), z.array(z.string().max(200)).max(200), z.null()]).optional(),
});

export type FilterGroupInput = { combinator: "AND" | "OR"; rules: z.infer<typeof filterRule>[]; groups?: FilterGroupInput[] };

export const filterGroupSchema: z.ZodType<FilterGroupInput> = z.lazy(() =>
  z.object({
    combinator: z.enum(["AND", "OR"]),
    rules: z.array(filterRule).max(40),
    groups: z.array(filterGroupSchema).max(10).optional(),
  }),
);

export const audienceEnum = z.enum(["LEADS", "STUDENTS", "TEACHERS", "ONBOARDED_TEACHERS"]);

export const audienceConfigSchema = z.object({
  mode: z.enum(["ALL", "SELECTED", "FILTERED"]),
  filter: filterGroupSchema.nullable().optional(),
  selectedIds: z.array(z.string().max(80)).max(20000).optional(),
  recipientRole: z.enum(["STUDENT", "PARENT", "BOTH"]).optional(),
});

const optionalText = (max: number) => z.string().max(max).nullable().optional();
const emailish = z.string().trim().max(254).email();

export const emailContentSchema = z.object({
  subject: z.string().trim().min(1, "Subject line is required").max(250),
  previewText: optionalText(250),
  header: optionalText(200),
  bodyHtml: z.string().min(1, "Email body is required").max(200_000),
  footer: optionalText(2000),
  ctaLabel: optionalText(80),
  ctaUrl: optionalText(1000),
  senderName: optionalText(100),
  replyTo: z.union([emailish, z.literal(""), z.null()]).optional(),
});

export const emailTemplateSchema = emailContentSchema.extend({
  name: z.string().trim().min(1, "Template name is required").max(120),
  category: z.string().trim().min(1).max(60),
  purpose: z.enum(["MARKETING", "SERVICE"]).default("MARKETING"),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
});

export const whatsappButtonSchema = z.object({
  type: z.enum(["QUICK_REPLY", "URL", "PHONE_NUMBER"]),
  text: z.string().trim().min(1).max(25),
  url: z.string().trim().max(2000).optional(),
  phone: z.string().trim().max(20).optional(),
});

export const whatsappTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores only (Meta's rule)."),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  language: z.string().trim().min(2).max(10),
  recipientType: z.enum(["STUDENTS", "TEACHERS", "LEADS", "TEACHER_LEADS", "TEACHER_ONBOARDING"]).default("LEADS"),
  tag: optionalText(60),
  headerType: z.enum(["NONE", "TEXT", "IMAGE", "VIDEO", "DOCUMENT"]).default("NONE"),
  headerText: optionalText(60),
  headerMediaUrl: optionalText(2000),
  body: z.string().trim().min(1, "Message body is required").max(1024),
  footer: optionalText(60),
  buttons: z.array(whatsappButtonSchema).max(10).optional(),
  variableExamples: z.record(z.string(), z.string().max(200)).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
});

export const scheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{1,2}:\d{2}$/),
  timezone: z.string().min(1).max(60).default("Asia/Kolkata"),
});

export const campaignSchema = z.object({
  name: z.string().trim().min(1, "Campaign name is required").max(150),
  description: optionalText(1000),
  audience: audienceEnum,
  audienceConfig: audienceConfigSchema,
  templateId: z.string().max(60).nullable().optional(),
  content: emailContentSchema,
  purpose: z.enum(["MARKETING", "SERVICE"]).default("MARKETING"),
  fromName: z.string().trim().min(1).max(100),
  fromEmail: emailish,
  replyTo: z.union([emailish, z.literal(""), z.null()]).optional(),
  sendMode: z.enum(["IMMEDIATE", "SCHEDULED"]).default("IMMEDIATE"),
  schedule: scheduleSchema.nullable().optional(),
});

export const stepSchema = z.object({
  key: z.string().min(1).max(40),
  type: z.enum(["SEND_EMAIL", "WAIT", "CONDITION"]),
  templateId: z.string().max(60).nullable().optional(),
  waitMinutes: z.number().int().nullable().optional(),
  condition: filterGroupSchema.nullable().optional(),
  nextKey: z.string().max(40).nullable().optional(),
  trueKey: z.string().max(40).nullable().optional(),
  falseKey: z.string().max(40).nullable().optional(),
});

export const automationSchema = z.object({
  name: z.string().trim().min(1, "Automation name is required").max(150),
  description: optionalText(1000),
  audience: audienceEnum,
  trigger: z.enum([
    "CONTACT_CREATED",
    "STATUS_CHANGED",
    "DEMO_BOOKED",
    "STUDENT_ENROLLED",
    "TEACHER_REGISTERED",
    "TEACHER_ONBOARDED",
    "PAYMENT_PENDING",
    "PACKAGE_RENEWAL_APPROACHING",
  ]),
  triggerConfig: z
    .object({
      toStatus: z.string().max(60).nullable().optional(),
      daysBefore: z.number().int().min(1).max(90).nullable().optional(),
      recipientRole: z.enum(["STUDENT", "PARENT", "BOTH"]).nullable().optional(),
    })
    .nullable()
    .optional(),
  entryFilter: filterGroupSchema.nullable().optional(),
  purpose: z.enum(["MARKETING", "SERVICE"]).default("MARKETING"),
  fromName: optionalText(100),
  replyTo: z.union([emailish, z.literal(""), z.null()]).optional(),
  entryStepKey: z.string().max(40).nullable().optional(),
  steps: z.array(stepSchema).max(50),
});

export const settingsSchema = z.object({
  companyName: z.string().trim().min(1).max(120),
  companyAddress: z.string().trim().max(300).default(""),
  supportEmail: z.union([emailish, z.literal("")]),
  supportNumber: z.string().trim().max(40).default(""),
  defaultFromName: z.string().trim().min(1).max(100),
  defaultFromEmail: z.union([emailish, z.literal("")]),
  defaultReplyTo: z.union([emailish, z.literal("")]),
  sendRatePerSecond: z.number().min(0.2).max(50),
  maxAttempts: z.number().int().min(1).max(8),
  consentMode: z.enum(["SOFT_OPT_IN", "EXPLICIT"]),
});

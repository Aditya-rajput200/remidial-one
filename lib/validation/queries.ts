import { z } from "zod";

const CATEGORIES = ["DOUBT", "EXTRA_CLASS", "TIMING_CHANGE", "TEACHER_CHANGE", "TEST_HELP", "PAYMENT", "OTHER"] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const raiseQuerySchema = z.object({
  studentId: z.string().min(1).optional(),
  subjectId: z.string().min(1).nullable().optional(),
  category: z.enum(CATEGORIES),
  description: z.string().trim().min(5, "Tell us a little more.").max(2000),
  priority: z.enum(PRIORITIES).optional(),
});

export const updateQuerySchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]).optional(),
  assignedToId: z.string().min(1).nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  resolutionNotes: z.string().trim().max(2000).nullable().optional(),
  note: z.string().trim().max(1000).optional(),
});

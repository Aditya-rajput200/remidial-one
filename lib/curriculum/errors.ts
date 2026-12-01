/**
 * Curriculum-layer errors. Messages are written for the admin or student on
 * screen (which chapter is in use, why a syllabus can't be published), so
 * lib/api/respond.ts surfaces them verbatim.
 */
export class CurriculumValidationError extends Error {
  status = 400 as const;
  constructor(message: string) {
    super(message);
    this.name = "CurriculumValidationError";
  }
}

export class CurriculumConflictError extends Error {
  status = 409 as const;
  constructor(message: string) {
    super(message);
    this.name = "CurriculumConflictError";
  }
}

export class CurriculumNotFoundError extends Error {
  status = 404 as const;
  constructor(message = "Not found") {
    super(message);
    this.name = "CurriculumNotFoundError";
  }
}

/** Thrown when migration 20261202090000_curriculum_layer hasn't been deployed yet. */
export class CurriculumStorageMissingError extends Error {
  status = 503 as const;
  constructor() {
    super(
      "The curriculum tables aren't set up yet. Deploy migration 20261202090000_curriculum_layer (npx prisma migrate deploy), then run the seed, and try again.",
    );
    this.name = "CurriculumStorageMissingError";
  }
}

const CURRICULUM_TABLES = /(Board|AcademicYear|Syllabus|LearningObjective|TopicPrerequisite|Misconception|StudentAcademicProfile|StudentAcademicSubject)/;

/** P2021 = table missing; P2022 = column missing (e.g. Chapter.syllabusId before deploy). */
export function isCurriculumStorageMissing(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  const message = error instanceof Error ? error.message : "";
  return /does not exist/i.test(message) && (CURRICULUM_TABLES.test(message) || /syllabusId|parentTopicId|conceptKey/.test(message));
}

/** Wraps a DB call so a not-yet-migrated database yields a clear 503 instead of a 500. */
export async function withCurriculumStorage<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isCurriculumStorageMissing(error)) throw new CurriculumStorageMissingError();
    throw error;
  }
}

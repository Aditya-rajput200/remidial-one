import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { BoardKind } from "@/lib/generated/prisma/enums";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { CurriculumConflictError, CurriculumNotFoundError, withCurriculumStorage } from "@/lib/curriculum/errors";

type Actor = { id: string };

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function createBoard(input: { code: string; name: string; kind: BoardKind }, actor: Actor) {
  return withCurriculumStorage(async () => {
    try {
      const count = await prisma.board.count();
      const board = await prisma.board.create({ data: { ...input, order: count } });
      await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.BOARD_CREATED, resourceType: "Board", resourceId: board.id, metadata: { code: board.code } });
      return board;
    } catch (error) {
      if (isUniqueViolation(error)) throw new CurriculumConflictError(`A board with code ${input.code} already exists.`);
      throw error;
    }
  });
}

export function updateBoard(id: string, input: { name?: string; kind?: BoardKind; isActive?: boolean; order?: number }, actor: Actor) {
  return withCurriculumStorage(async () => {
    const existing = await prisma.board.findUnique({ where: { id } });
    if (!existing) throw new CurriculumNotFoundError("Board not found");
    const board = await prisma.board.update({ where: { id }, data: input });
    await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.BOARD_UPDATED, resourceType: "Board", resourceId: id, metadata: input });
    return board;
  });
}

/** "YYYY-MM-DD" → a Date at UTC midnight, matching Postgres DATE semantics. */
function toDate(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function createAcademicYear(input: { label: string; startsOn: string; endsOn: string; isCurrent: boolean }, actor: Actor) {
  return withCurriculumStorage(async () => {
    try {
      const year = await prisma.$transaction(async (tx) => {
        if (input.isCurrent) await tx.academicYear.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
        return tx.academicYear.create({
          data: { label: input.label, startsOn: toDate(input.startsOn), endsOn: toDate(input.endsOn), isCurrent: input.isCurrent },
        });
      });
      await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.ACADEMIC_YEAR_CREATED, resourceType: "AcademicYear", resourceId: year.id, metadata: { label: year.label } });
      return year;
    } catch (error) {
      if (isUniqueViolation(error)) throw new CurriculumConflictError(`Academic year ${input.label} already exists.`);
      throw error;
    }
  });
}

/** Exactly one current year at a time (also backed by the AcademicYear_one_current_key partial index). */
export function setCurrentAcademicYear(id: string, actor: Actor) {
  return withCurriculumStorage(async () => {
    const existing = await prisma.academicYear.findUnique({ where: { id } });
    if (!existing) throw new CurriculumNotFoundError("Academic year not found");
    const year = await prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({ where: { isCurrent: true, NOT: { id } }, data: { isCurrent: false } });
      return tx.academicYear.update({ where: { id }, data: { isCurrent: true } });
    });
    await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.ACADEMIC_YEAR_SET_CURRENT, resourceType: "AcademicYear", resourceId: id, metadata: { label: year.label } });
    return year;
  });
}

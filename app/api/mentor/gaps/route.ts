import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { mentorStudentIds } from "@/lib/learning/access";

/**
 * Class-wide learning gaps across the mentor's own students (taught or
 * assigned): per topic, how many students have evidence, how many are
 * struggling (level ≤ 2 with ≥ 3 answers, or under 50%), and the average
 * level — worst first. Aggregates only; per-student detail stays behind the
 * per-student learning view.
 */
export async function GET() {
  try {
    const user = await requireRole("MENTOR");
    const studentIds = await mentorStudentIds(user.id);
    if (!studentIds.length) return NextResponse.json({ students: 0, topics: [] });
    const rows = await prisma.topicMastery.findMany({
      where: { studentId: { in: studentIds }, evidenceCount: { gt: 0 } },
      select: {
        level: true,
        score: true,
        evidenceCount: true,
        topic: {
          select: {
            id: true,
            name: true,
            chapter: {
              select: {
                name: true,
                syllabus: { select: { classLevel: true, subject: { select: { name: true } }, board: { select: { code: true } } } },
              },
            },
          },
        },
      },
    });
    type Row = (typeof rows)[number];
    const byTopic = new Map<string, { topic: Row["topic"]; students: number; struggling: number; levelSum: number }>();
    for (const r of rows) {
      const e = byTopic.get(r.topic.id) ?? { topic: r.topic, students: 0, struggling: 0, levelSum: 0 };
      e.students += 1;
      e.levelSum += r.level;
      if (r.evidenceCount >= 3 && (r.level <= 2 || Number(r.score) < 0.5)) e.struggling += 1;
      byTopic.set(r.topic.id, e);
    }
    const topics = [...byTopic.values()]
      .map((e) => {
        const s = e.topic.chapter.syllabus;
        return {
          topicId: e.topic.id,
          topicName: e.topic.name,
          chapterName: e.topic.chapter.name,
          syllabus: s ? `${s.board.code} · Class ${s.classLevel} · ${s.subject.name}` : null,
          students: e.students,
          struggling: e.struggling,
          averageLevel: Math.round((e.levelSum / e.students) * 10) / 10,
        };
      })
      .sort((a, b) => b.struggling - a.struggling || a.averageLevel - b.averageLevel)
      .slice(0, 50);
    return NextResponse.json({ students: studentIds.length, topics });
  } catch (error) {
    return errorResponse(error);
  }
}

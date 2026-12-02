"use client";

import { useMemo, useState } from "react";
import { useApi } from "@/lib/client/apiCache";
import { Select } from "@/components/ui/Select";
import type { SyllabusTree, TopicNode } from "@/components/curriculum/types";

export type SyllabusClassification = {
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  objectiveIds: string[];
};

type SyllabusOption = { id: string; label: string; status: string };

/**
 * Board syllabus → chapter → topic/subtopic → learning objectives. Questions
 * classified here are the only ones the Class 3–12 selector can use (review
 * requires a syllabus topic). Lists published syllabi, plus drafts for
 * curriculum managers so content can be written ahead of launch.
 */
export function SyllabusTopicPicker({
  value,
  onChange,
}: {
  value: SyllabusClassification;
  onChange: (next: SyllabusClassification) => void;
}) {
  const [syllabusId, setSyllabusId] = useState("");
  const { data: list } = useApi<{ syllabi: SyllabusOption[] }>("/api/curriculum/syllabi");
  const { data: tree } = useApi<SyllabusTree>(syllabusId ? `/api/curriculum/syllabi/${syllabusId}` : null);

  const chapter = tree?.chapters.find((c) => c.id === value.chapterId);
  const topics = useMemo(() => {
    const flat: (TopicNode & { depth: number })[] = [];
    for (const t of chapter?.topics ?? []) {
      flat.push({ ...t, depth: 0 });
      for (const s of t.subtopics ?? []) flat.push({ ...s, depth: 1 });
    }
    return flat;
  }, [chapter]);
  // Objectives anywhere in the chapter may be linked; show the chosen topic's first.
  const objectives = useMemo(() => {
    const chosen = topics.find((t) => t.id === value.topicId);
    const rest = topics.filter((t) => t.id !== value.topicId);
    return [...(chosen ? [chosen] : []), ...rest].flatMap((t) => t.objectives.map((o) => ({ ...o, topicName: t.name })));
  }, [topics, value.topicId]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          aria-label="Syllabus"
          value={syllabusId}
          onChange={(e) => {
            setSyllabusId(e.target.value);
            onChange({ objectiveIds: [] });
          }}
        >
          <option value="">{list?.syllabi.length === 0 ? "No published syllabi yet" : "Choose a syllabus…"}</option>
          {(list?.syllabi ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
              {s.status === "DRAFT" ? " (draft)" : ""}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Chapter"
          value={value.chapterId ?? ""}
          disabled={!tree}
          onChange={(e) => onChange({ subjectId: tree?.syllabus.subject.id, chapterId: e.target.value || undefined, objectiveIds: [] })}
        >
          <option value="">Chapter…</option>
          {(tree?.chapters ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select
          aria-label="Topic"
          value={value.topicId ?? ""}
          disabled={!chapter}
          onChange={(e) => onChange({ ...value, topicId: e.target.value || undefined })}
        >
          <option value="">Topic…</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.depth ? "— " : ""}
              {t.name}
            </option>
          ))}
        </Select>
      </div>
      {objectives.length ? (
        <div className="flex flex-col gap-1.5 rounded-xl border border-border p-3">
          <p className="text-xs font-medium text-muted">Learning objectives this question tests</p>
          {objectives.map((o) => (
            <label key={o.id} className="flex items-start gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-1"
                checked={value.objectiveIds.includes(o.id)}
                onChange={(e) =>
                  onChange({
                    ...value,
                    objectiveIds: e.target.checked ? [...value.objectiveIds, o.id] : value.objectiveIds.filter((id) => id !== o.id),
                  })
                }
              />
              <span>
                <span className="mr-1.5 text-xs font-semibold text-muted">{o.code}</span>
                {o.statement}
                <span className="ml-1 text-xs text-muted-2">· {o.topicName}</span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

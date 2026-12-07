"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";

type Values = { bio: string | null; qualifications: string | null; teachingStyle: string | null; profileVideoUrl: string | null; profileImageUrl: string | null };

export function PublicProfileEditor({ initial, busy, onSave }: { initial: Values; busy: boolean; onSave: (values: Values) => Promise<boolean> }) {
  const [values, setValues] = useState<Values>(initial);
  const set = (key: keyof Values, value: string) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm leading-relaxed text-muted">These details appear on the public mentor directory and profile. Only active mentors are listed publicly.</p>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Introduction
        <Textarea rows={5} maxLength={4000} placeholder="A short introduction for students and families" value={values.bio ?? ""} onChange={(event) => set("bio", event.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Qualifications
        <Textarea rows={3} maxLength={1000} placeholder="Degrees, certifications, or relevant credentials" value={values.qualifications ?? ""} onChange={(event) => set("qualifications", event.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Teaching approach
        <Textarea rows={3} maxLength={2000} placeholder="How you help learners make progress" value={values.teachingStyle ?? ""} onChange={(event) => set("teachingStyle", event.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Profile photo URL
        <Input type="url" maxLength={500} placeholder="https://…" value={values.profileImageUrl ?? ""} onChange={(event) => set("profileImageUrl", event.target.value)} />
        <span className="text-xs font-normal text-muted">Paste a public image URL. This also updates the mentor’s account photo.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Introduction video URL
        <Input type="url" maxLength={500} placeholder="https://… (YouTube or Vimeo link)" value={values.profileVideoUrl ?? ""} onChange={(event) => set("profileVideoUrl", event.target.value)} />
        <span className="text-xs font-normal text-muted">Use a public YouTube or Vimeo link. Leave blank to hide the video section.</span>
      </label>
      <div>
        <Button size="sm" variant="primary-black" disabled={busy} onClick={() => void onSave(values)}>
          {busy ? "Saving…" : "Save public profile"}
        </Button>
      </div>
    </div>
  );
}

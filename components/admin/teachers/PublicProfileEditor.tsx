"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";

type Values = {
  bio: string | null;
  qualifications: string | null;
  teachingStyle: string | null;
  profileVideoUrl: string | null;
  profileImageUrl: string | null;
  isPublicProfile: boolean;
};

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const videoTypes = ["video/mp4", "video/webm"];

export function PublicProfileEditor({ mentorId, initial, busy, onSave }: { mentorId: string; initial: Values; busy: boolean; onSave: (values: Values) => Promise<boolean> }) {
  const [values, setValues] = useState<Values>(initial);
  const [uploading, setUploading] = useState<"image" | "video" | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [uploadNeedsSave, setUploadNeedsSave] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const set = (key: keyof Values, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));

  async function uploadMedia(kind: "image" | "video", file?: File) {
    if (!file) return;
    const accepted = kind === "image" ? imageTypes : videoTypes;
    const maxSize = kind === "image" ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
    if (!accepted.includes(file.type)) {
      setUploadError(kind === "image" ? "Choose a PNG, JPEG, or WebP image." : "Choose an MP4, WebM, or MOV video.");
      return;
    }
    if (file.size > maxSize) {
      setUploadError(kind === "image" ? "Images must be 5 MB or smaller." : "Videos must be 100 MB or smaller.");
      return;
    }
    setUploading(kind);
    setUploadProgress(0);
    setUploadError("");
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-100) || (kind === "image" ? "profile.jpg" : "intro.mp4");
      const blob = await upload(`${mentorId}/profile-${kind}/${safeName}`, file, {
        access: "public",
        contentType: file.type,
        handleUploadUrl: `/api/admin/mentors/${mentorId}/profile-media`,
        clientPayload: kind,
        onUploadProgress: ({ percentage }) => setUploadProgress(Math.round(percentage)),
      });
      set(kind === "image" ? "profileImageUrl" : "profileVideoUrl", blob.url);
      setUploadNeedsSave(true);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed. Try again.");
    } finally {
      setUploading(null);
    }
  }

  async function saveProfile() {
    if (await onSave(values)) setUploadNeedsSave(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm leading-relaxed text-muted">These details appear on the public mentor directory and profile when the profile is enabled and the mentor is active.</p>
      <label className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-sm">
        <input className="mt-1 h-4 w-4 accent-lime-600" type="checkbox" checked={values.isPublicProfile} disabled={busy || uploading !== null} onChange={(event) => set("isPublicProfile", event.target.checked)} />
        <span><b className="block text-ink">Is public profile</b><span className="text-xs text-muted">Show this mentor in the public directory and allow visitors to open their profile.</span></span>
      </label>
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
      <div className="space-y-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Profile photo URL
          <Input type="url" maxLength={500} placeholder="https://…" value={values.profileImageUrl ?? ""} onChange={(event) => set("profileImageUrl", event.target.value)} />
          <span className="text-xs font-normal text-muted">Upload a PNG, JPEG, or WebP image (5 MB max), or paste a public image URL.</span>
        </label>
        <input ref={imageInput} className="hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void uploadMedia("image", file); }} />
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary-outline" disabled={uploading !== null || busy} onClick={() => imageInput.current?.click()}>{uploading === "image" ? `Uploading ${uploadProgress}%…` : "Upload photo"}</Button>
          {values.profileImageUrl ? <Button type="button" size="sm" variant="ghost" disabled={uploading !== null || busy} onClick={() => set("profileImageUrl", "")}>Remove photo</Button> : null}
        </div>
        {values.profileImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={values.profileImageUrl} alt="Profile photo preview" className="h-20 w-20 rounded-full border border-border object-cover" />
        ) : null}
      </div>
      <div className="space-y-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Introduction video URL
          <Input type="url" maxLength={500} placeholder="https://…" value={values.profileVideoUrl ?? ""} onChange={(event) => set("profileVideoUrl", event.target.value)} />
          <span className="text-xs font-normal text-muted">Paste a YouTube or Vimeo link, or upload an MP4 or WebM video (100 MB max).</span>
        </label>
        <input ref={videoInput} className="hidden" type="file" accept="video/mp4,video/webm" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void uploadMedia("video", file); }} />
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary-outline" disabled={uploading !== null || busy} onClick={() => videoInput.current?.click()}>{uploading === "video" ? `Uploading ${uploadProgress}%…` : "Upload video"}</Button>
          {values.profileVideoUrl ? <Button type="button" size="sm" variant="ghost" disabled={uploading !== null || busy} onClick={() => set("profileVideoUrl", "")}>Remove video</Button> : null}
        </div>
      </div>
      {uploadError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{uploadError}</p> : null}
      {uploadNeedsSave && !uploading ? <p className="text-xs text-emerald-700">Upload complete. Save the profile to apply the new file.</p> : null}
      <div>
        <Button size="sm" variant="primary-black" disabled={busy || uploading !== null} onClick={() => void saveProfile()}>
          {busy ? "Saving…" : "Save public profile"}
        </Button>
      </div>
    </div>
  );
}

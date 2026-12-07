"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { blogVideoEmbedUrl, blogVideoThumbnailUrl, type BlogVideo } from "@/lib/blog/video";

export function BlogVideo({
  video,
  title,
  summary,
  thumbnailUrl,
}: {
  video: BlogVideo;
  title: string;
  summary: string | null;
  thumbnailUrl: string | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const youtubeThumbnail = blogVideoThumbnailUrl(video);
  const thumbnail = thumbnailUrl ?? youtubeThumbnail;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) {
      const timer = setTimeout(() => setInView(true), 0);
      return () => clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px", threshold: 0.35 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const watchUrl = video.provider === "youtube" ? `https://www.youtube.com/watch?v=${video.id}` : `https://www.instagram.com/${video.path}/${video.id}/`;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm" aria-label="Related video">
      <div ref={containerRef} className={`relative overflow-hidden bg-slate-950 ${video.provider === "youtube" ? "aspect-video" : video.path === "reel" || video.path === "reels" ? "aspect-[9/16] max-h-[520px]" : "aspect-[4/5] max-h-[520px]"}`}>
        {inView ? (
          <iframe
            src={blogVideoEmbedUrl(video)}
            title={`${title} video`}
            className={`absolute inset-0 h-full w-full border-0 ${video.provider === "instagram" ? "bg-white" : ""}`}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; clipboard-write"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <>
            {thumbnail ? (
              <Image src={thumbnail} alt={`${title} video thumbnail`} fill sizes="(max-width: 1023px) 100vw, 400px" className="object-cover" priority={false} unoptimized />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-white">
                <Play className="h-10 w-10" aria-hidden />
              </div>
            )}
            <div className="absolute inset-0 grid place-items-center bg-black/20">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-slate-950 shadow-lg" aria-hidden>
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              </span>
            </div>
          </>
        )}
      </div>
      <div className="p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-2">{video.provider === "youtube" ? "YouTube video" : "Instagram video"}</p>
        <h2 className="mt-1 text-base font-semibold leading-snug text-ink">{title}</h2>
        {summary ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{summary}</p> : null}
        <a href={watchUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-lime-ink underline-offset-4 hover:underline">
          Open on {video.provider === "youtube" ? "YouTube" : "Instagram"}
        </a>
      </div>
    </section>
  );
}

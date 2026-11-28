"use client";

import { useState } from "react";
import Image from "next/image";
import { Play } from "lucide-react";
import { cn } from "@/lib/cn";

export function VideoHero({
  src,
  poster,
  className,
}: {
  src?: string;
  poster?: string;
  className?: string;
}) {
  const [playing, setPlaying] = useState(false);

  if (src && playing) {
    return (
      <div className={cn("aspect-video w-full overflow-hidden rounded-3xl bg-ink", className)}>
        <video
          src={src}
          poster={poster}
          controls
          autoPlay
          playsInline
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative aspect-video w-full overflow-hidden rounded-3xl bg-ink",
        className
      )}
    >
      {poster ? (
        <>
          <Image
            src={poster}
            alt=""
            fill
            sizes="(min-width: 1280px) 1200px, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
          <div className="absolute inset-0 bg-ink/25 transition-colors duration-300 group-hover:bg-ink/15" aria-hidden />
        </>
      ) : null}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <button
          type="button"
          onClick={() => src && setPlaying(true)}
          disabled={!src}
          aria-label="Play video"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-gradient text-white shadow-lift transition-transform duration-200 hover:scale-105 disabled:cursor-default disabled:hover:scale-100 sm:h-20 sm:w-20"
        >
          <Play className="h-7 w-7 translate-x-0.5 sm:h-8 sm:w-8" fill="currentColor" aria-hidden />
        </button>
        {!poster ? (
          <p className="text-sm font-medium text-white/70 sm:text-base">
            Watch how Remedial One works
          </p>
        ) : null}
      </div>
    </div>
  );
}

import type { ReactNode } from "react";
import Image from "next/image";
import { GraduationCap } from "lucide-react";

export function AuthShell({
  eyebrow,
  title,
  description,
  image,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  /**
   * Optional illustration shown on the right (lg+), with the form on the left.
   * The artwork carries the headline visually, so the title stays as an
   * sr-only <h1> for screen readers.
   */
  image?: { src: string; alt: string };
  children: ReactNode;
}) {
  if (image) {
    return (
      <div className="grid lg:min-h-[calc(100vh-4.5rem)] lg:grid-cols-2">
        <div className="flex items-center justify-center px-5 py-10 sm:px-8 lg:py-14">
          <div className="w-full max-w-sm">
            <h1 className="sr-only">{title}</h1>
            {children}
          </div>
        </div>

        {/* One image for both layouts: a 16:9 banner above the form on mobile
            (cropped to the artwork's headline), the full right column on lg+. */}
        <div className="relative order-first aspect-video w-full overflow-hidden bg-white lg:order-none lg:aspect-auto">
          <Image
            src={image.src}
            alt={image.alt}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover object-[50%_12%] lg:object-center"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-[calc(100vh-4.5rem)] lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-ink p-12 text-white lg:flex">
        <span className="text-sm font-semibold uppercase tracking-wide text-lime">{eyebrow}</span>
        <div className="flex flex-col gap-4">
          <GraduationCap className="h-10 w-10 text-lime" strokeWidth={1.5} aria-hidden />
          <h1 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">{title}</h1>
          <p className="max-w-sm text-sm leading-relaxed text-white/70">{description}</p>
        </div>
        <p className="text-xs text-white/40">One Student. One Mentor. One Learning Journey.</p>
      </div>

      <div className="flex items-center justify-center px-5 py-14 sm:px-8">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

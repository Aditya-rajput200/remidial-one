export type BlogVideo =
  | { provider: "youtube"; id: string }
  | { provider: "instagram"; id: string; path: "p" | "reel" | "reels" | "tv" };

/** Accept canonical video links only; never pass arbitrary hosts to an iframe. */
export function parseBlogVideoUrl(raw: string): BlogVideo | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");

    if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
      const segments = url.pathname.split("/").filter(Boolean);
      const id =
        (url.pathname === "/watch" ? url.searchParams.get("v") : null) ??
        (["embed", "shorts", "live"].includes(segments[0] ?? "") ? segments[1] : null);
      return id && /^[\w-]{11}$/.test(id) ? { provider: "youtube", id } : null;
    }

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[\w-]{11}$/.test(id) ? { provider: "youtube", id } : null;
    }

    if (host === "instagram.com") {
      const segments = url.pathname.split("/").filter(Boolean);
      const id = ["p", "reel", "reels", "tv"].includes(segments[0] ?? "") ? segments[1] : null;
      const path = segments[0] as "p" | "reel" | "reels" | "tv" | undefined;
      return id && path && /^[A-Za-z0-9_-]+$/.test(id) ? { provider: "instagram", id, path } : null;
    }

    return null;
  } catch {
    return null;
  }
}

export function blogVideoEmbedUrl(video: BlogVideo): string {
  return video.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&mute=1&playsinline=1&controls=1&rel=0`
    : `https://www.instagram.com/${video.path}/${video.id}/embed/`;
}

export function blogVideoThumbnailUrl(video: BlogVideo): string | null {
  return video.provider === "youtube" ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : null;
}

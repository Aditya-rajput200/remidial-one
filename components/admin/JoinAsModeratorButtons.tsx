import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * The two ways an admin with `meetings.join_any` can enter a class:
 *  - visibly, listed to the student and teacher as "Name (Moderator)";
 *  - invisibly, as a hidden observer (video only, no publishing).
 * The room page passes the choice to the token route, which audits it either
 * way. Both are bound by the same join window as everyone else.
 */
export function JoinAsModeratorButtons({ classId }: { classId: string }) {
  return (
    <>
      <Button href={`/session/${classId}/room?mode=visible`} size="sm" variant="secondary-outline" className="gap-1.5">
        <Eye className="h-4 w-4" aria-hidden />
        Join visibly
      </Button>
      <Button href={`/session/${classId}/room?mode=hidden`} size="sm" variant="secondary-outline" className="gap-1.5">
        <EyeOff className="h-4 w-4" aria-hidden />
        Observe invisibly
      </Button>
    </>
  );
}

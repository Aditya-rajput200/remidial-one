// Shared (client + server) shapes for student <-> teacher messaging. No
// server-only imports here: the dashboard components type against these.

/** A single message in a thread. */
export type MessageDto = {
  id: string;
  body: string;
  createdAt: string;
  /** True when the current viewer wrote it — the UI aligns on this, not on role. */
  fromSelf: boolean;
  senderName: string;
  readAt: string | null;
};

/**
 * One row in the inbox. `counterpartId` is the *other* party's profile id
 * (MentorProfile.id when a student is viewing, StudentProfile.id when a
 * mentor is). The thread itself may not exist in the database yet — an
 * assigned pair that has never spoken still appears here, with
 * `lastMessage: null` — so the UI addresses threads by counterpart, never by
 * a thread id it might not have.
 */
export type ThreadSummaryDto = {
  counterpartId: string;
  counterpartName: string;
  counterpartAvatarUrl: string | null;
  subjectName: string | null;
  lastMessage: { body: string; createdAt: string; fromSelf: boolean } | null;
  unreadCount: number;
};

export type ThreadDetailDto = {
  counterpartId: string;
  counterpartName: string;
  counterpartAvatarUrl: string | null;
  subjectName: string | null;
  messages: MessageDto[];
};

export const MESSAGE_MAX_LENGTH = 4000;

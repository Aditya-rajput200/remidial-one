/**
 * Where a whiteboard's HTTP side lives. A real class's board is booking-
 * scoped (the default, built from bookingId); a teacher-demo board uses the
 * demo-room routes instead (see app/demo-room). The WebSocket protocol,
 * canvas and tools are identical either way.
 */
export type WhiteboardSource = {
  /** POST → { ticket, wsUrl, whiteboard, pages, permission, isModerator }. Also the reconnect identity. */
  ticketUrl: string;
  /** POST multipart (file, filename, + extra fields) → { url }. */
  uploadUrl: string;
  uploadFields?: Record<string, string>;
  /** POST { imageDataUrl } → AI class notes. Omit to hide the button. */
  notesUrl?: string;
};

export function bookingWhiteboardSource(bookingId: string): WhiteboardSource {
  return {
    ticketUrl: `/api/bookings/${bookingId}/whiteboard-ticket`,
    uploadUrl: "/api/whiteboard-uploads",
    uploadFields: { bookingId },
    notesUrl: `/api/bookings/${bookingId}/class-notes`,
  };
}

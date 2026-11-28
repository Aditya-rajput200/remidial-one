import { MessagesView } from "@/components/dashboard/MessagesView";

export default function StudentMessagesPage() {
  return (
    <MessagesView
      title="Messages"
      description="Talk to the teachers assigned to your subjects."
      emptyTitle="No conversations yet"
      emptyDescription="Once your advisor assigns a teacher for a subject, you can message them here."
    />
  );
}

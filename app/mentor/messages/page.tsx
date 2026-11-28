import { MessagesView } from "@/components/dashboard/MessagesView";

export default function MentorMessagesPage() {
  return (
    <MessagesView
      title="Messages"
      description="Conversations with the students assigned to you."
      emptyTitle="No conversations yet"
      emptyDescription="Students show up here once they're assigned to you or have a class scheduled with you."
    />
  );
}

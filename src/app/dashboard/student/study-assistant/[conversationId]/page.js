import StudyAssistantWorkspace from "@/components/student/study-assistant/StudyAssistantWorkspace";

export const metadata = { title: "Study Assistant | StudyNest" };

export default async function StudyConversationPage({ params }) {
  const { conversationId } = await params;
  return <StudyAssistantWorkspace conversationId={conversationId} />;
}

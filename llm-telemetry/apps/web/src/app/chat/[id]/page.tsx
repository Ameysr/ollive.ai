import { Sidebar } from '../../../components/Sidebar';
import { ConversationView } from './ConversationView';

interface PageProps {
  params: { id: string };
}

export default function ConversationPage({ params }: PageProps) {
  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar activeConversationId={params.id} />
      <main className="flex-1 flex flex-col min-w-0">
        <ConversationView conversationId={params.id} />
      </main>
    </div>
  );
}

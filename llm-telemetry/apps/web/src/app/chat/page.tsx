import { Sidebar } from '../../components/Sidebar';

export default function ChatPage() {
  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />

      {/* Empty state */}
      <main className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="w-20 h-20 rounded-2xl bg-[#7c3aed]/20 flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-[#7c3aed]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-[#f0f0f0] mb-2">LLM Telemetry Chat</h1>
          <p className="text-[#888888] text-sm max-w-sm">
            Select a conversation from the sidebar or create a new one to get started.
          </p>
          <div className="mt-6 flex items-center justify-center gap-4 text-xs text-[#888888]">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
              Anthropic Claude
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
              OpenAI GPT
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

'use client';

import { ConversationList } from './ConversationList';

interface SidebarProps {
  activeConversationId?: string;
}

export function Sidebar({ activeConversationId }: SidebarProps) {
  return (
    <aside className="w-[280px] flex-shrink-0 bg-[#0f0f0f] border-r border-[#2a2a2a] flex flex-col h-full">
      {/* Logo / Header */}
      <div className="px-4 py-4 border-b border-[#2a2a2a]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#7c3aed] flex items-center justify-center">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <span className="text-[#f0f0f0] font-semibold text-sm">LLM Telemetry</span>
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-hidden">
        <ConversationList activeConversationId={activeConversationId} />
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-[#2a2a2a]">
        <a
          href="http://localhost:3002"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-xs text-[#888888] hover:text-[#f0f0f0] transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Grafana Dashboard
        </a>
      </div>
    </aside>
  );
}

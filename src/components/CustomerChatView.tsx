import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  MessageCircle,
  Mic,
  MicOff,
  Send,
} from 'lucide-react';
import type { ChatMessage, Customer } from '../types/pressing';

interface CustomerChatViewProps {
  customer: Customer;
  messages: ChatMessage[];
  viewerRole: 'customer' | 'worker';
  onBack: () => void;
  onSendMessage: (customerId: string, text: string, sender: 'customer' | 'worker', isVoiceNote?: boolean) => void;
}

export function CustomerChatView({
  customer,
  messages,
  viewerRole,
  onBack,
  onSendMessage,
}: CustomerChatViewProps) {
  const [draft, setDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const thread = messages
    .filter((m) => m.customerId === customer.id)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(customer.id, trimmed, viewerRole);
    setDraft('');
  };

  const handleMicToggle = () => {
    if (recording) {
      setRecording(false);
      onSendMessage(customer.id, 'Voice message recorded', viewerRole, true);
    } else {
      setRecording(true);
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-100 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 truncate">
              {viewerRole === 'customer'
                ? 'Chat with Laundry Service'
                : `Chat with ${customer.name}`}
            </h1>
            <p className="text-xs text-slate-500 truncate">Laundry session conversation</p>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-4 flex flex-col">
        <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-2xs flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">Chat</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Talk directly about this laundry session.
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
              <AudioLines className="w-5 h-5" />
            </div>
          </div>

          <div className="flex-1 p-4 sm:p-5 overflow-y-auto flex flex-col justify-between min-h-[320px]">
            {thread.length === 0 ? (
              <div className="my-auto mx-auto w-full max-w-sm rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center">
                <p className="text-sm font-medium text-slate-500">
                  No messages yet. Start the conversation.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {thread.map((msg) => {
                  const isOwn = msg.sender === viewerRole;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          isOwn
                            ? 'bg-gradient-to-r from-[#0D9488] to-[#0891B2] text-white rounded-br-sm'
                            : 'bg-slate-100 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        {msg.isVoiceNote && (
                          <span className="inline-flex items-center gap-1.5 font-semibold mr-1.5">
                            <AudioLines className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span>{msg.text}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1 px-1 tabular-nums">
                        {msg.sender === 'customer' ? customer.name : 'Judmi Pressing'} ·{' '}
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })}
                <div ref={feedEndRef} />
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="sticky bottom-0 z-20 bg-white border-t border-slate-100 px-4 py-3 pb-safe">
        <form onSubmit={handleSend} className="max-w-3xl mx-auto flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message..."
            aria-label="Write a message"
            className="flex-1 min-h-[46px] rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />

          <button
            type="button"
            onClick={handleMicToggle}
            aria-label={recording ? 'Stop recording voice message' : 'Record voice message'}
            className={`min-h-[46px] min-w-[46px] rounded-full flex items-center justify-center transition-colors shrink-0 ${
              recording
                ? 'bg-[#E11D48] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="min-h-[46px] min-w-[46px] rounded-full bg-gradient-to-r from-[#0D9488] to-[#0891B2] text-white flex items-center justify-center shadow-xs hover:opacity-95 disabled:opacity-45 transition-opacity shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </footer>
    </div>
  );
}

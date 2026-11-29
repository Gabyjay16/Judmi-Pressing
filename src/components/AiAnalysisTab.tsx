import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Clock, Loader2, Send, Sparkles, TrendingUp, Users } from 'lucide-react';
import type { Customer, LaundrySession } from '../types/pressing';
import {
  buildLocalDataSummary,
  computeBusinessInsights,
  formatFCFA,
} from '../utils/pressingLogic';

interface AiAnalysisTabProps {
  customers: Customer[];
  sessions: LaundrySession[];
  onOpenCustomer: (customerId: string) => void;
}

const QUICK_PROMPTS = [
  'Summarize pending clothes',
  'Top paying customers',
  'Weekly revenue breakdown',
  'Draft pickup reminders',
];

interface AnalysisEntry {
  id: string;
  prompt: string;
  aiText?: string;
  localReport: string;
  apiNotice?: string;
  createdAt: string;
}

function renderInlineSegments(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <span key={idx} className="font-mono text-xs bg-slate-200/70 text-slate-800 px-1.5 py-0.5 rounded">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedInsight({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm text-slate-700 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (/^#{1,4}\s+/.test(line)) {
          const heading = line.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
          return (
            <h3 key={idx} className="text-sm font-bold text-slate-900 pt-1">
              {heading}
            </h3>
          );
        }

        if (/^[-*•]\s+/.test(line)) {
          const content = line.replace(/^[-*•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#0D9488] shrink-0" />
              <p className="flex-1">{renderInlineSegments(content)}</p>
            </div>
          );
        }

        if (/^\*\*[^*]+\*\*:?$/.test(line)) {
          return (
            <h3 key={idx} className="text-sm font-bold text-slate-900 pt-1">
              {line.replace(/\*\*/g, '')}
            </h3>
          );
        }

        return <p key={idx}>{renderInlineSegments(line)}</p>;
      })}
    </div>
  );
}

export function AiAnalysisTab({
  customers,
  sessions,
  onOpenCustomer,
}: AiAnalysisTabProps) {
  const [promptInput, setPromptInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<AnalysisEntry[]>([]);

  const insights = computeBusinessInsights(customers, sessions);
  const topCustomer = insights.topCustomers[0];

  const runAnalysis = async (promptText: string) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt || loading) return;

    setLoading(true);
    const localReport = buildLocalDataSummary(cleanPrompt, customers, sessions);

    const snapshot = {
      totalCustomers: customers.length,
      totalSessions: sessions.length,
      openBacklogCount: insights.openBacklogCount,
      openBacklogValueFCFA: insights.openBacklogValue,
      completedCount: insights.completedCount,
      weeklyRevenueFCFA: insights.weeklyRevenue,
      allTimeRevenueFCFA: insights.totalRevenue,
      averageOrderValueFCFA: insights.averageOrderValue,
      topCustomers: insights.topCustomers.slice(0, 5).map((c) => ({
        name: c.name,
        phone: c.phone,
        totalSpentFCFA: c.totalSpent,
        sessionCount: c.sessionCount,
        openCount: c.openCount,
      })),
      urgentOpenSessions: insights.urgentOpenSessions.map((s) => ({
        customerName: s.customerName,
        phone: s.phone,
        priceFCFA: s.price,
        createdAt: s.createdAt,
        photoCount: s.photoCount,
        starred: s.starred,
      })),
    };

    try {
      const response = await fetch('/api/ai-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          businessSnapshot: snapshot,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        analysis?: string;
        error?: string;
      };

      if (response.ok && data.analysis) {
        setEntries((prev) => [
          {
            id: `ai-${Date.now()}`,
            prompt: cleanPrompt,
            aiText: data.analysis,
            localReport,
            createdAt: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
          },
          ...prev,
        ]);
      } else {
        setEntries((prev) => [
          {
            id: `ai-${Date.now()}`,
            prompt: cleanPrompt,
            localReport,
            apiNotice: data.error || 'AI service could not complete the request. Live ledger report shown below.',
            createdAt: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
          },
          ...prev,
        ]);
      }
    } catch {
      setEntries((prev) => [
        {
          id: `ai-${Date.now()}`,
          prompt: cleanPrompt,
          localReport,
          apiNotice: 'Unable to reach AI analysis endpoint. Showing live ledger breakdown.',
          createdAt: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    const q = promptInput;
    setPromptInput('');
    void runAnalysis(q);
  };

  return (
    <section aria-labelledby="ai-analysis-heading" className="space-y-5">
      <div>
        <h1 id="ai-analysis-heading" className="text-2xl font-extrabold tracking-tight text-slate-900">
          AI Analysis
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Actionable business intelligence across your laundry sessions, backlog, and revenue.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706]">
            <Clock className="w-4 h-4" />
            <span>Open Backlog</span>
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tabular-nums">
            {insights.openBacklogCount} sessions
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {formatFCFA(insights.openBacklogValue)} pending
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488]">
            <Users className="w-4 h-4" />
            <span>Top Paying Customer</span>
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 truncate">
            {topCustomer ? topCustomer.name : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {topCustomer ? `${formatFCFA(topCustomer.totalSpent)} total` : 'No sessions yet'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#059669]">
            <TrendingUp className="w-4 h-4" />
            <span>Weekly Revenue</span>
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tabular-nums">
            {formatFCFA(insights.weeklyRevenue)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Avg {formatFCFA(insights.averageOrderValue)} per order
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Ask Judmi Assistant</h2>
            <p className="text-xs text-slate-500">Tap a quick prompt or ask a custom question</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => void runAnalysis(chip)}
              className="min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-[#0D9488] px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Ask a business analysis question"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="e.g. Which customers have the most open garments?"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
          />
          <button
            type="submit"
            disabled={loading || !promptInput.trim()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2 text-sm font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Analyze</span>
          </button>
        </form>

        {loading && (
          <div className="rounded-2xl border border-teal-100 bg-teal-50/50 p-4 flex items-center gap-3 text-xs font-semibold text-[#0D9488]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Analyzing live Judmi Pressing sessions and revenue trends...</span>
          </div>
        )}

        {entries.length > 0 && (
          <div className="space-y-3 pt-2" data-testid="ai-analysis-results">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0D9488]">{entry.prompt}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{entry.createdAt}</span>
                </div>

                {entry.aiText ? (
                  <FormattedInsight text={entry.aiText} />
                ) : (
                  <>
                    {entry.apiNotice && (
                      <div className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs text-[#D97706] flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{entry.apiNotice}</span>
                      </div>
                    )}
                    <div className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                      {entry.localReport}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Actionable Priority Queue</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {insights.urgentOpenSessions.length} open shown
          </span>
        </div>

        {insights.urgentOpenSessions.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">
            All sessions are completed. Great job keeping up with the pressing queue!
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {insights.urgentOpenSessions.map((item) => (
              <div
                key={item.sessionId}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 truncate">
                      {item.customerName}
                    </span>
                    {item.starred && (
                      <span className="rounded-full bg-[#FEF9C3] px-2 py-0.5 text-[10px] font-bold text-[#CA8A04]">
                        ★ Priority
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {item.photoCount} photo(s) · {formatFCFA(item.price)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenCustomer(item.customerId)}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-teal-50 hover:text-[#0D9488] px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors shrink-0"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

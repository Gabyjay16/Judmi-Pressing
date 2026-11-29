import React from 'react';
import { Sparkles, Star, TrendingUp, Users } from 'lucide-react';
import type { TabId } from '../types/pressing';

interface BottomNavProps {
  activeTab: TabId;
  starredCount: number;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  { id: 'ai-analysis', label: 'AI Analysis', icon: Sparkles },
];

export function BottomNav({ activeTab, starredCount, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-100 pb-safe"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-4 h-[60px]">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                isActive ? 'text-[#0D9488]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive && id === 'starred' ? 'fill-[#0D9488]' : ''}`} />
                {id === 'starred' && starredCount > 0 && (
                  <span className="sr-only">{starredCount} starred sessions</span>
                )}
              </div>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { GamePhase, TOTAL_DRAFT_PICKS, useGameStore } from '@/store/useGameStore';

export default function TopBar() {
  const { phase, currentPickIndex, schedule, setPhase, resetToLobby } =
    useGameStore();

  const seasonReady =
    currentPickIndex >= TOTAL_DRAFT_PICKS || schedule.length > 0;

  const tabs: Array<{ id: GamePhase; label: string; enabled: boolean }> = [
    { id: 'draft', label: 'DRAFT', enabled: true },
    { id: 'rooms', label: 'ONLINE', enabled: true },
    { id: 'free_mode', label: 'FREE MODE', enabled: true },
    { id: 'quick_match', label: 'QUICK MATCH', enabled: true },
    { id: 'season', label: 'SEASON', enabled: seasonReady },
    { id: 'table', label: 'TABLE', enabled: seasonReady },
    { id: 'playoffs', label: 'PLAYOFFS', enabled: seasonReady },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#070d12]/95 backdrop-blur border-b border-white/[0.08]">
      <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
        {/* Left: Condensed white "IPL VERSE" with electric emerald green dot */}
        <button
          onClick={() => setPhase('setup')}
          className="flex items-center gap-2 cursor-pointer group shrink-0"
        >
          <span className="w-2 h-2 rounded-full bg-[#22e56b]" />
          <span className="font-display text-2xl tracking-wider text-white group-hover:text-[#22e56b] transition-snappy">
            IPL VERSE
          </span>
        </button>

        {/* Center: Clean horizontal tab strip with emerald active state */}
        <nav className="hidden md:flex items-center gap-1 bg-[#0d1720] p-1 rounded-lg border border-white/[0.08]">
          {tabs.map((t) => {
            const active =
              phase === t.id ||
              (t.id === 'draft' && (phase === 'xi_builder' || phase === 'setup'));
            return (
              <button
                key={t.id}
                disabled={!t.enabled}
                onClick={() => {
                  if (t.id === 'draft' && phase === 'setup') {
                    setPhase('setup');
                  } else {
                    setPhase(t.id);
                  }
                }}
                className={`px-3 py-1 rounded-md text-[11px] font-bold tracking-wider transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Mobile compact nav */}
        <nav className="flex md:hidden items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = phase === t.id;
            return (
              <button
                key={t.id}
                disabled={!t.enabled}
                onClick={() => setPhase(t.id)}
                className={`px-2 py-1 rounded text-[10px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-30 ${
                  active
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'text-slate-400'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Subtle RESET button */}
        <button
          onClick={resetToLobby}
          title="Reset to Setup"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold tracking-wider text-slate-300 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          RESET
        </button>
      </div>
    </header>
  );
}

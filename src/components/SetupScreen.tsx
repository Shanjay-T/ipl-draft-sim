'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Dices,
  Eye,
  EyeOff,
  History,
  Layers,
  Play,
  Shield,
  Sliders,
  Users,
  Zap,
} from 'lucide-react';
import { ACTIVE_FRANCHISES } from '@/data/franchises';
import { useGameStore } from '@/store/useGameStore';
import { DraftMode } from '@/types/tournament';

const COLOR_SWATCHES = [
  '#22e56b',
  '#38bdf8',
  '#f59e0b',
  '#ec4899',
  '#a855f7',
  '#ef4444',
  '#14b8a6',
];

export default function SetupScreen() {
  const {
    config,
    seasonHistory,
    setDifficulty,
    setResultMode,
    updateExpansionTeam,
    setPhase,
    startNewDraft,
  } = useGameStore();

  const [draftMode, setDraftMode] = useState<DraftMode>(config.draftMode);
  const [seedInput, setSeedInput] = useState<string>(String(config.seed));

  const handleLaunch = () => {
    const parsedSeed = parseInt(seedInput, 10);
    startNewDraft({
      draftMode,
      seed: Number.isFinite(parsedSeed)
        ? parsedSeed
        : Math.floor(100000 + Math.random() * 899999),
    });
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0d1720] border border-white/[0.08] text-[#22e56b] text-[11px] font-bold uppercase tracking-widest">
            12-Team League • 10 Real IPL Franchises + 2 Expansion Teams
          </div>
          <h1 className="font-display text-4xl sm:text-5xl text-white tracking-wide">
            PICK THE MODE THAT SUITS YOU
          </h1>
          <p className="text-slate-400 text-sm max-w-2xl mx-auto">
            Player 1 & Player 2 draft 15-player All-Time IPL squads head-to-head, then battle the 10 current real-life IPL franchises across a 66-match league + Page-Playoffs.
          </p>
        </div>

        {/* Two Independent Choices */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Axis 1: Difficulty */}
          <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                1. Difficulty
              </span>
              <span className="text-[11px] text-[#22e56b] font-semibold">
                Ratings Visibility
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => setDifficulty('classic')}
                className={`w-full text-left p-4 rounded-lg border transition cursor-pointer ${
                  config.difficulty === 'classic'
                    ? 'bg-[#22e56b]/10 border-[#22e56b]'
                    : 'bg-[#070d12]/70 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xl text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#22e56b]" />
                    CLASSIC
                  </span>
                  {config.difficulty === 'classic' && (
                    <span className="w-5 h-5 rounded-full bg-[#22e56b] text-[#070d12] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Ratings are shown, best legal picks are highlighted, and a live{' '}
                  <span className="text-slate-200 font-medium">Captain&apos;s Report</span>{' '}
                  flags a thin attack before you play.
                </p>
              </button>

              <button
                onClick={() => setDifficulty('from_memory')}
                className={`w-full text-left p-4 rounded-lg border transition cursor-pointer ${
                  config.difficulty === 'from_memory'
                    ? 'bg-[#22e56b]/10 border-[#22e56b]'
                    : 'bg-[#070d12]/70 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xl text-white flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-amber-400" />
                    FROM MEMORY
                  </span>
                  {config.difficulty === 'from_memory' && (
                    <span className="w-5 h-5 rounded-full bg-[#22e56b] text-[#070d12] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Ratings and recommendations are hidden. Pure cricket-knowledge draft based on player, team, and season.
                </p>
              </button>
            </div>
          </div>

          {/* Axis 2: Result Mode */}
          <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                2. Result Mode
              </span>
              <span className="text-[11px] text-[#22e56b] font-semibold">
                Season Pacing
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => setResultMode('match_by_match')}
                className={`w-full text-left p-4 rounded-lg border transition cursor-pointer ${
                  config.resultMode === 'match_by_match'
                    ? 'bg-[#22e56b]/10 border-[#22e56b]'
                    : 'bg-[#070d12]/70 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xl text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#22e56b]" />
                    MATCH BY MATCH
                  </span>
                  {config.resultMode === 'match_by_match' && (
                    <span className="w-5 h-5 rounded-full bg-[#22e56b] text-[#070d12] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Both users lock fresh XIs, up to 4 Impact Subs & tactics before matches after seeing the opposition, Pitch, Weather, and Day/Night + Dew slot.
                </p>
              </button>

              <button
                onClick={() => setResultMode('quick_result')}
                className={`w-full text-left p-4 rounded-lg border transition cursor-pointer ${
                  config.resultMode === 'quick_result'
                    ? 'bg-[#22e56b]/10 border-[#22e56b]'
                    : 'bg-[#070d12]/70 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xl text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    QUICK RESULT
                  </span>
                  {config.resultMode === 'quick_result' && (
                    <span className="w-5 h-5 rounded-full bg-[#22e56b] text-[#070d12] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Lock your XIs once and auto-play through the 66-match league and Page-Playoffs.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* 2 Expansion Franchises Setup */}
        <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#22e56b]" />
              3. Create 2 Human Expansion Franchises (30-Pick Head-to-Head Draft)
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Draft Engine:</span>
              <button
                onClick={() => setDraftMode('stumpverse')}
                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                  draftMode === 'stumpverse'
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'bg-[#070d12] text-slate-300 border border-white/[0.08]'
                }`}
              >
                <Dices className="w-3 h-3 inline mr-1" />
                StumpVerse Roll
              </button>
              <button
                onClick={() => setDraftMode('classic')}
                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                  draftMode === 'classic'
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'bg-[#070d12] text-slate-300 border border-white/[0.08]'
                }`}
              >
                Open Pool
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { slot: 1 as const, team: config.user1, grp: 'Group A' },
              { slot: 2 as const, team: config.user2, grp: 'Group B' },
            ].map(({ slot, team, grp }) => (
              <div
                key={slot}
                className="bg-[#070d12] border border-white/[0.08] rounded-lg p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded font-black text-xs text-[#070d12]"
                      style={{ backgroundColor: team.primaryColor }}
                    >
                      {team.code || `P${slot}`}
                    </span>
                    <span className="font-display text-lg text-white">
                      PLAYER {slot}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {grp}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      Team Name
                    </label>
                    <input
                      type="text"
                      value={team.name}
                      onChange={(e) =>
                        updateExpansionTeam(slot, { name: e.target.value })
                      }
                      className="w-full bg-[#0d1720] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#22e56b]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      Code (3-4)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={team.code}
                      onChange={(e) =>
                        updateExpansionTeam(slot, {
                          code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                        })
                      }
                      className="w-full bg-[#0d1720] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs font-mono font-bold text-white uppercase focus:outline-none focus:border-[#22e56b]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">
                    Accent Color
                  </span>
                  <div className="flex items-center gap-1.5">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        onClick={() =>
                          updateExpansionTeam(slot, { primaryColor: c })
                        }
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer transition ${
                          team.primaryColor === c
                            ? 'border-white scale-110'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 10 Real AI IPL Franchises Strip */}
          <div className="pt-2 border-t border-white/[0.08] space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3 h-3 text-amber-400" />
              10 Real-Life IPL Franchises (AI-Controlled • Locked Current Squads)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVE_FRANCHISES.map((f) => (
                <span
                  key={f.code}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#070d12] border border-white/[0.08] text-[11px] font-bold text-slate-300"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: f.primaryColor }}
                  />
                  {f.code}
                  <span className="text-[9px] text-slate-500">Grp {f.group}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Action Bar + Seed */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#0d1720] border border-white/[0.08] rounded-xl p-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-slate-400">
              Campaign Seed:
            </label>
            <input
              type="text"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-28 bg-[#070d12] border border-white/[0.12] rounded-md px-2.5 py-1.5 text-xs font-mono text-[#22e56b] focus:outline-none focus:border-[#22e56b]"
            />
            <button
              onClick={() => setPhase('free_mode')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#070d12] hover:bg-white/[0.06] border border-white/[0.12] text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#22e56b]" />
              Free Mode Deck
            </button>
            <button
              onClick={() => setPhase('quick_match')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#070d12] hover:bg-white/[0.06] border border-white/[0.12] text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Quick Match
            </button>
          </div>

          <button
            onClick={handleLaunch}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-display text-xl tracking-wider shadow-lg shadow-[#22e56b]/20 transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            START 30-PICK DRAFT
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Past Campaigns */}
        {seasonHistory.length > 0 && (
          <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-[#22e56b]" />
              Past Campaigns ({seasonHistory.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {seasonHistory.slice(0, 4).map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-lg bg-[#070d12] border border-white/[0.08] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-[#22e56b]">{h.champion}</span>{' '}
                    <span className="text-slate-400">def. {h.runnerUp}</span>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {h.userFranchise} (#{h.userFinishRank}) •{' '}
                      {h.user2Franchise ?? 'P2'} (#{h.user2FinishRank ?? '—'}) • Seed:{' '}
                      <span className="font-mono text-slate-300">{h.seed ?? '—'}</span>
                    </div>
                  </div>
                  {h.seed && (
                    <button
                      onClick={() => setSeedInput(String(h.seed))}
                      className="px-2.5 py-1 rounded bg-[#0d1720] hover:bg-white/[0.08] border border-white/[0.1] text-[10px] font-bold text-slate-300 cursor-pointer"
                    >
                      Use Seed
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

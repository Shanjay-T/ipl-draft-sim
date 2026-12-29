'use client';

import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Award, Download, RotateCcw, Trophy } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';

export default function AwardsScreen() {
  const { seasonHistory, getTeamMap, resetToLobby } = useGameStore();
  const latest = seasonHistory[0];
  const cardRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const teamMap = useMemo(() => getTeamMap(), [getTeamMap]);

  if (!latest) return null;
  const champName = teamMap[latest.champion]?.name ?? latest.champion;

  const handleExport = async () => {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const url = await toPng(cardRef.current, {
        backgroundColor: '#070d12',
        pixelRatio: 2,
      });
      const a = document.createElement('a');
      a.download = `stumpipl-awards-${latest.champion}.png`;
      a.href = url;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 flex flex-col items-center justify-center p-4 md:p-8 space-y-6">
      <div
        ref={cardRef}
        className="w-full max-w-2xl bg-[#0d1720] border border-[#22e56b]/40 rounded-2xl p-6 md:p-8 shadow-2xl space-y-6"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#22e56b]">
              STUMPIPL • 12-TEAM SEASON AWARDS • SEED #{latest.seed ?? '—'}
            </div>
            <h1 className="font-display text-4xl text-white mt-1">
              {champName}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              IPL Champions • Defeated {latest.runnerUp} in the Final
            </p>
          </div>
          <div className="w-16 h-16 rounded-xl bg-[#22e56b]/15 border border-[#22e56b]/40 flex items-center justify-center">
            <Trophy className="w-9 h-9 text-[#22e56b]" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#070d12] border border-white/[0.08]">
            <div className="text-[10px] uppercase text-slate-400 font-bold">
              Final Player of the Match
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {latest.finalPotm.name}
            </div>
            <div className="text-xs text-[#22e56b]">{latest.finalPotm.team}</div>
          </div>

          <div className="p-4 rounded-xl bg-[#070d12] border border-orange-500/30">
            <div className="text-[10px] uppercase text-orange-400 font-bold flex items-center gap-1">
              <Award className="w-3.5 h-3.5" /> Orange Cap
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {latest.orangeCap.name}
            </div>
            <div className="text-xs text-slate-300">
              {latest.orangeCap.team} • {latest.orangeCap.runs} Runs
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#070d12] border border-purple-500/30">
            <div className="text-[10px] uppercase text-purple-400 font-bold flex items-center gap-1">
              <Award className="w-3.5 h-3.5" /> Purple Cap
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {latest.purpleCap.name}
            </div>
            <div className="text-xs text-slate-300">
              {latest.purpleCap.team} • {latest.purpleCap.wickets} Wickets
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#070d12] border border-[#22e56b]/30">
            <div className="text-[10px] uppercase text-[#22e56b] font-bold">
              Most Valuable Player (MVP)
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {latest.mvp.name}
            </div>
            <div className="text-xs text-slate-300">
              {latest.mvp.team} • {latest.mvp.points} MVP pts
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-slate-400 pt-2 border-t border-white/[0.08]">
          {latest.userFranchise} finished #{latest.userFinishRank} •{' '}
          {latest.user2Franchise ?? 'P2'} finished #{latest.user2FinishRank ?? '—'} • Seed #{latest.seed ?? '—'}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-bold text-sm cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporting...' : 'Export Awards PNG'}
        </button>
        <button
          onClick={resetToLobby}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d1720] hover:bg-white/[0.08] border border-white/[0.1] text-white font-bold text-sm cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          New Campaign
        </button>
      </div>
    </div>
  );
}

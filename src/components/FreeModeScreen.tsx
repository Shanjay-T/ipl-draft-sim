'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Layers, Search } from 'lucide-react';
import { getFranchiseColor, isDefunctFranchise } from '@/data/franchises';
import { ALL_DECK_KEYS, useGameStore } from '@/store/useGameStore';
import { FranchiseCode } from '@/types/player';

const CHAMPIONS_SET = new Set([
  'RR_2008',
  'DCH_2009',
  'CSK_2010',
  'CSK_2011',
  'KKR_2012',
  'MI_2013',
  'KKR_2014',
  'MI_2015',
  'SRH_2016',
  'MI_2017',
  'CSK_2018',
  'MI_2019',
  'MI_2020',
  'CSK_2021',
  'GT_2022',
  'CSK_2023',
  'KKR_2024',
  'RCB_2025',
]);

const FINALISTS_SET = new Set([
  'CSK_2008',
  'RCB_2009',
  'MI_2010',
  'RCB_2011',
  'CSK_2012',
  'CSK_2013',
  'PBKS_2014',
  'CSK_2015',
  'RCB_2016',
  'RPS_2017',
  'SRH_2018',
  'CSK_2019',
  'DC_2020',
  'KKR_2021',
  'RR_2022',
  'GT_2023',
  'SRH_2024',
]);

export default function FreeModeScreen() {
  const { customDeckKeys, setCustomDeckKeys, toggleDeckKey, startNewDraft } =
    useGameStore();
  const [search, setSearch] = useState('');

  const selectedSet = useMemo(() => new Set(customDeckKeys), [customDeckKeys]);

  const toggleGroup = (predicate: (key: string) => boolean) => {
    const matching = ALL_DECK_KEYS.filter(predicate);
    const allSelected = matching.every((k) => selectedSet.has(k));
    if (allSelected) {
      setCustomDeckKeys(customDeckKeys.filter((k) => !matching.includes(k)));
    } else {
      const merged = new Set([...customDeckKeys, ...matching]);
      setCustomDeckKeys(Array.from(merged));
    }
  };

  const filteredKeys = useMemo(() => {
    if (!search.trim()) return ALL_DECK_KEYS;
    const q = search.toLowerCase();
    return ALL_DECK_KEYS.filter((k) => k.toLowerCase().includes(q));
  }, [search]);

  const inCount = customDeckKeys.length;
  const outCount = ALL_DECK_KEYS.length - inCount;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 px-4 py-8 pb-24">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-2 border-b border-white/[0.08] pb-5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#22e56b]/15 text-[#22e56b] text-[11px] font-bold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            Custom Deck Builder
          </div>
          <h1 className="font-display text-4xl text-white">WHAT IS FREE MODE?</h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Curate your exact IPL player universe before drafting. Toggle entire eras, championship tiers, defunct franchises, or individual Franchise + Season squads IN or OUT.
          </p>
        </div>

        {/* Era & Tier Chips */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Era Chips
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '2008–2013', min: 2008, max: 2013 },
                { label: '2014–2017', min: 2014, max: 2017 },
                { label: '2018–2022', min: 2018, max: 2022 },
                { label: '2023–2026', min: 2023, max: 2026 },
              ].map((era) => {
                const matching = ALL_DECK_KEYS.filter((k) => {
                  const yr = Number(k.split('_')[1]);
                  return yr >= era.min && yr <= era.max;
                });
                const active =
                  matching.length > 0 && matching.every((k) => selectedSet.has(k));
                return (
                  <button
                    key={era.label}
                    onClick={() =>
                      toggleGroup((k) => {
                        const yr = Number(k.split('_')[1]);
                        return yr >= era.min && yr <= era.max;
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#22e56b]/15 border-[#22e56b] text-[#22e56b]'
                        : 'bg-[#070d12] border-white/[0.08] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {era.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Tier & Legacy Chips
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                {
                  label: 'Champions',
                  fn: (k: string) => CHAMPIONS_SET.has(k),
                },
                {
                  label: 'Finalists',
                  fn: (k: string) => FINALISTS_SET.has(k),
                },
                {
                  label: 'Playoff Teams',
                  fn: (k: string) =>
                    CHAMPIONS_SET.has(k) || FINALISTS_SET.has(k),
                },
                {
                  label: 'Defunct Teams (DCH, KTK, PWI, RPS, GL)',
                  fn: (k: string) =>
                    isDefunctFranchise(k.split('_')[0] as FranchiseCode),
                },
              ].map((tier) => {
                const matching = ALL_DECK_KEYS.filter(tier.fn);
                const active =
                  matching.length > 0 && matching.every((k) => selectedSet.has(k));
                return (
                  <button
                    key={tier.label}
                    onClick={() => toggleGroup(tier.fn)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#22e56b]/15 border-[#22e56b] text-[#22e56b]'
                        : 'bg-[#070d12] border-white/[0.08] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Search + Squad Toggle Grid */}
        <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter squads (e.g. RCB, 2016, DCH, MI)..."
                className="w-full bg-[#070d12] border border-white/[0.1] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#22e56b]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCustomDeckKeys(ALL_DECK_KEYS)}
                className="px-3 py-1.5 rounded-lg bg-[#070d12] border border-white/[0.1] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Select All
              </button>
              <button
                onClick={() => setCustomDeckKeys([])}
                className="px-3 py-1.5 rounded-lg bg-[#070d12] border border-white/[0.1] text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 max-h-[48vh] overflow-y-auto pr-1">
            {filteredKeys.map((k) => {
              const [code, season] = k.split('_');
              const isIn = selectedSet.has(k);
              return (
                <button
                  key={k}
                  onClick={() => toggleDeckKey(k)}
                  className={`px-2.5 py-2 rounded-lg border text-left transition flex items-center justify-between cursor-pointer ${
                    isIn
                      ? 'bg-[#22e56b]/10 border-[#22e56b] text-white'
                      : 'bg-[#070d12]/60 border-white/[0.06] text-slate-500 opacity-55 hover:opacity-85'
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-extrabold flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: getFranchiseColor(code as FranchiseCode),
                        }}
                      />
                      {season} {code}
                    </div>
                  </div>
                  {isIn && <Check className="w-3 h-3 text-[#22e56b]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Sticky Footer Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-[#0a1219]/95 backdrop-blur border-t border-white/[0.08] px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="text-xs sm:text-sm font-bold tracking-wide">
            <span className="text-slate-400">YOUR DECK:</span>{' '}
            <span className="text-[#22e56b] tabular-nums">{inCount} in</span>
            <span className="text-slate-500 mx-1.5">•</span>
            <span className="text-slate-400 tabular-nums">{outCount} out</span>
          </div>

          <button
            onClick={() => startNewDraft()}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-display text-lg tracking-wider cursor-pointer"
          >
            LAUNCH DRAFT
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

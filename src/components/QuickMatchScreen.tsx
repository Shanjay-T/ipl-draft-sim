'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CloudSun,
  Crown,
  Dices,
  Moon,
  Play,
  Sliders,
  Tv,
  Zap,
} from 'lucide-react';
import currentSquadsData from '@/data/currentSquads.json';
import playersData from '@/data/players.json';
import { ACTIVE_FRANCHISES } from '@/data/franchises';
import {
  autoSelectBestXI,
  MAX_IMPACT_SUBS,
  validateMatchdaySheet,
} from '@/lib/engine/draft';
import { resolvePlayerPhaseSplits } from '@/lib/engine/simulate';
import { useGameStore } from '@/store/useGameStore';
import { ActiveFranchiseCode, PlayerSeason } from '@/types/player';
import { MatchConditions, MatchTactic, TeamRoster } from '@/types/tournament';
import LiveMatchModal from './LiveMatchModal';

const ALL_PLAYERS = playersData as PlayerSeason[];
const CURRENT_SQUADS = currentSquadsData as Record<
  ActiveFranchiseCode,
  PlayerSeason[]
>;

interface QuickTeamOption {
  id: string;
  label: string;
  code: string;
  group: 'current' | 'drafted' | 'historical';
  squad: PlayerSeason[];
}

export default function QuickMatchScreen() {
  const { config, rosters, launchQuickMatch } = useGameStore();

  const teamOptions = useMemo<QuickTeamOption[]>(() => {
    const opts: QuickTeamOption[] = [];

    // 1. Drafted user teams (if drafted)
    for (const exp of [config.user1, config.user2]) {
      const r = rosters[exp.code];
      if (r && r.squad.length >= 11) {
        opts.push({
          id: `drafted_${exp.code}`,
          label: `Drafted: ${exp.name} (${exp.code})`,
          code: exp.code,
          group: 'drafted',
          squad: r.squad,
        });
      }
    }

    // 2. 10 Current Real IPL Squads
    for (const f of ACTIVE_FRANCHISES) {
      opts.push({
        id: `current_${f.code}`,
        label: `Current ${f.code} — ${f.name}`,
        code: f.code,
        group: 'current',
        squad: CURRENT_SQUADS[f.code as ActiveFranchiseCode] ?? [],
      });
    }

    // 3. Historical (season, franchiseCode) squads
    const histMap = new Map<string, PlayerSeason[]>();
    for (const p of ALL_PLAYERS) {
      const k = `${p.season}_${p.franchiseCode}`;
      const list = histMap.get(k) ?? [];
      list.push(p);
      histMap.set(k, list);
    }
    const histKeys = Array.from(histMap.keys()).sort((a, b) => {
      const [sa, fa] = a.split('_');
      const [sb, fb] = b.split('_');
      if (sb !== sa) return Number(sb) - Number(sa);
      return fa.localeCompare(fb);
    });
    for (const k of histKeys) {
      const [season, code] = k.split('_');
      opts.push({
        id: `hist_${k}`,
        label: `${season} ${code}`,
        code: `${code}_${season}`,
        group: 'historical',
        squad: histMap.get(k) ?? [],
      });
    }

    return opts;
  }, [config.user1, config.user2, rosters]);

  const [teamAId, setTeamAId] = useState<string>('current_CSK');
  const [teamBId, setTeamBId] = useState<string>('current_MI');

  const buildSideState = (opt: QuickTeamOption, sideKey: string) => {
    const auto = autoSelectBestXI(opt.squad);
    return {
      code: sideKey,
      squad: opt.squad,
      startingXI: auto.startingXI,
      impactSubs: auto.impactSubs,
      captainId: auto.captainId,
    };
  };

  const optA = teamOptions.find((o) => o.id === teamAId) ?? teamOptions[0];
  const optB = teamOptions.find((o) => o.id === teamBId) ?? teamOptions[1];

  const [sideA, setSideA] = useState(() => buildSideState(optA, 'TEAM_A'));
  const [sideB, setSideB] = useState(() => buildSideState(optB, 'TEAM_B'));
  const [tacticA, setTacticA] = useState<MatchTactic>('normal');
  const [tacticB, setTacticB] = useState<MatchTactic>('normal');
  const [swapSourceA, setSwapSourceA] = useState<string | null>(null);
  const [swapSourceB, setSwapSourceB] = useState<string | null>(null);

  const [venue, setVenue] = useState<string>(ACTIVE_FRANCHISES[0].homeVenue);
  const [pitch, setPitch] = useState<MatchConditions['pitch']>('Balanced');
  const [weather, setWeather] = useState<MatchConditions['weather']>('Clear');
  const [timeSlot, setTimeSlot] =
    useState<MatchConditions['timeSlot']>('Night • Dew');
  const [tossChoice, setTossChoice] = useState<'random' | 'A' | 'B'>('random');

  const handleSelectTeamA = (id: string) => {
    setTeamAId(id);
    const found = teamOptions.find((o) => o.id === id);
    if (found) {
      setSideA(buildSideState(found, 'TEAM_A'));
      setSwapSourceA(null);
    }
  };

  const handleSelectTeamB = (id: string) => {
    setTeamBId(id);
    const found = teamOptions.find((o) => o.id === id);
    if (found) {
      setSideB(buildSideState(found, 'TEAM_B'));
      setSwapSourceB(null);
    }
  };

  const handleRandomizeConditions = () => {
    const v =
      ACTIVE_FRANCHISES[Math.floor(Math.random() * ACTIVE_FRANCHISES.length)];
    const pitches: MatchConditions['pitch'][] = [
      'Balanced',
      'Green seamer',
      'Dry turner',
      'Flat deck',
    ];
    const weathers: MatchConditions['weather'][] = [
      'Clear',
      'Overcast',
      'Hot & dry',
    ];
    setVenue(v.homeVenue);
    setPitch(pitches[Math.floor(Math.random() * pitches.length)]);
    setWeather(weathers[Math.floor(Math.random() * weathers.length)]);
    setTimeSlot(Math.random() < 0.7 ? 'Night • Dew' : 'Day');
  };

  const valA = useMemo(
    () =>
      validateMatchdaySheet(sideA.squad, sideA.startingXI, sideA.impactSubs),
    [sideA]
  );
  const valB = useMemo(
    () =>
      validateMatchdaySheet(sideB.squad, sideB.startingXI, sideB.impactSubs),
    [sideB]
  );

  // Distinct display codes for match simulation
  const codeA = optA.code === optB.code ? `${optA.code} (A)` : optA.code;
  const codeB = optA.code === optB.code ? `${optB.code} (B)` : optB.code;

  const handlePlay = (instant: boolean) => {
    const matchRosters: Record<string, TeamRoster> = {
      [codeA]: {
        franchiseCode: codeA,
        isUser: true,
        squad: sideA.squad,
        startingXI: sideA.startingXI,
        impactSubs: sideA.impactSubs,
        captainId: sideA.captainId,
      },
      [codeB]: {
        franchiseCode: codeB,
        isUser: true,
        squad: sideB.squad,
        startingXI: sideB.startingXI,
        impactSubs: sideB.impactSubs,
        captainId: sideB.captainId,
      },
    };

    const forceBatFirst =
      tossChoice === 'A' ? codeA : tossChoice === 'B' ? codeB : undefined;

    launchQuickMatch({
      match: {
        id: `quick_${Date.now()}`,
        matchNumber: 1,
        stage: 'league',
        homeTeam: codeA,
        awayTeam: codeB,
        venue,
        conditions: { pitch, weather, timeSlot },
        status: 'scheduled',
      },
      rosters: matchRosters,
      tactics: {
        [codeA]: tacticA,
        [codeB]: tacticB,
      },
      instant,
      forceBatFirst,
    });
  };

  const renderSidePanel = (
    title: string,
    selectedId: string,
    onSelect: (id: string) => void,
    side: typeof sideA,
    setSide: React.Dispatch<React.SetStateAction<typeof sideA>>,
    tactic: MatchTactic,
    setTactic: (t: MatchTactic) => void,
    swapSource: string | null,
    setSwapSource: (id: string | null) => void,
    validation: ReturnType<typeof validateMatchdaySheet>
  ) => {
    const pMap = new Map(side.squad.map((p) => [p.id, p]));
    const xi = side.startingXI
      .map((id) => pMap.get(id))
      .filter((p): p is PlayerSeason => Boolean(p));
    const bench = side.squad.filter((p) => !side.startingXI.includes(p.id));

    const handleSwapClick = (targetId: string) => {
      if (!swapSource) {
        setSwapSource(targetId);
        return;
      }
      if (swapSource === targetId) {
        setSwapSource(null);
        return;
      }
      const srcInXI = side.startingXI.includes(swapSource);
      const tgtInXI = side.startingXI.includes(targetId);
      if (srcInXI !== tgtInXI) {
        const xiId = srcInXI ? swapSource : targetId;
        const benchId = srcInXI ? targetId : swapSource;
        const nextXI = side.startingXI.map((id) =>
          id === xiId ? benchId : id
        );
        const nextSubs = side.impactSubs
          .filter((id) => id !== benchId)
          .concat(side.impactSubs.includes(benchId) ? [xiId] : [])
          .slice(0, MAX_IMPACT_SUBS);
        const nextCap = side.captainId === xiId ? benchId : side.captainId;
        setSide({
          ...side,
          startingXI: nextXI,
          impactSubs: nextSubs,
          captainId: nextCap,
        });
      }
      setSwapSource(null);
    };

    const toggleSub = (id: string) => {
      const exists = side.impactSubs.includes(id);
      const nextSubs = exists
        ? side.impactSubs.filter((s) => s !== id)
        : side.impactSubs.length < MAX_IMPACT_SUBS
        ? [...side.impactSubs, id]
        : side.impactSubs;
      setSide({ ...side, impactSubs: nextSubs });
    };

    return (
      <div className="bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-xl text-white">{title}</span>
          <div className="flex items-center gap-1 bg-[#070d12] p-0.5 rounded border border-white/[0.08]">
            {(['attacking', 'normal', 'defensive'] as MatchTactic[]).map((t) => (
              <button
                key={t}
                onClick={() => setTactic(t)}
                className={`px-2 py-1 rounded text-[10px] font-bold capitalize cursor-pointer ${
                  tactic === t
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <select
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full bg-[#070d12] border border-white/[0.12] rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-[#22e56b]"
        >
          {teamOptions.some((o) => o.group === 'drafted') && (
            <optgroup label="Your Drafted Squads">
              {teamOptions
                .filter((o) => o.group === 'drafted')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
            </optgroup>
          )}
          <optgroup label="Current IPL Franchises">
            {teamOptions
              .filter((o) => o.group === 'current')
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
          </optgroup>
          <optgroup label="All-Time Historical Squads (2008–2026)">
            {teamOptions
              .filter((o) => o.group === 'historical')
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
          </optgroup>
        </select>

        {!validation.valid ? (
          <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{validation.errors[0]}</span>
          </div>
        ) : (
          <div className="p-2 rounded bg-[#22e56b]/10 border border-[#22e56b]/30 text-[11px] text-[#22e56b] flex items-center justify-between">
            <span className="flex items-center gap-1 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> XI Valid ({validation.overseasInXI}/4 OS)
            </span>
            <span className="text-[10px] text-slate-300">
              {swapSource ? 'Tap a bench/XI player to swap' : 'Tap player to swap'}
            </span>
          </div>
        )}

        <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
          {xi.map((p, i) => {
            const sp = resolvePlayerPhaseSplits(p);
            const isBwl = p.role === 'BOWL';
            const pp = isBwl ? sp.ppBowl : sp.ppBat;
            const mid = isBwl ? sp.midBowl : sp.midBat;
            const dth = isBwl ? sp.deathBowl : sp.deathBat;
            const bowlTag = p.bowlingStyle?.includes('Off-break')
              ? 'OFF'
              : p.bowlingStyle?.includes('Leg-break')
              ? 'LEG'
              : p.bowlingStyle?.includes('Slow left-arm') || p.bowlingStyle?.includes('Left-arm wrist')
              ? 'LAO'
              : p.bowlingStyle && p.bowlingStyle !== 'None'
              ? 'PACE'
              : null;
            const pillCls = (v: number) =>
              v >= 85
                ? 'text-[#22e56b]'
                : v >= 70
                ? 'text-slate-300'
                : 'text-amber-400';

            return (
              <div
                key={p.id}
                onClick={() => handleSwapClick(p.id)}
                className={`px-2.5 py-1.5 rounded-md border text-xs flex items-center justify-between gap-2 cursor-pointer transition-snappy ${
                  swapSource === p.id
                    ? 'bg-amber-500/20 border-amber-400'
                    : 'bg-[#070d12] border-white/[0.08] hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="flex flex-col">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (i === 0) return;
                        const next = [...side.startingXI];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        setSide({ ...side, startingXI: next });
                      }}
                      disabled={i === 0}
                      className="text-slate-500 hover:text-[#22e56b] disabled:opacity-20 cursor-pointer"
                    >
                      <ArrowUp className="w-2.5 h-2.5 stroke-[1.5]" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (i === xi.length - 1) return;
                        const next = [...side.startingXI];
                        [next[i + 1], next[i]] = [next[i], next[i + 1]];
                        setSide({ ...side, startingXI: next });
                      }}
                      disabled={i === xi.length - 1}
                      className="text-slate-500 hover:text-[#22e56b] disabled:opacity-20 cursor-pointer"
                    >
                      <ArrowDown className="w-2.5 h-2.5 stroke-[1.5]" />
                    </button>
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-white">
                      {i + 1}. {p.name}{' '}
                    </span>
                    <span className="text-[9px] text-slate-400 font-bold uppercase">
                      {p.battingHand}
                      {bowlTag ? ` | ${bowlTag}` : ''}
                    </span>
                    <span className="ml-1.5 inline-flex items-center gap-1 text-[9px] font-bold tabular-nums">
                      <span className="text-slate-600">|</span>
                      <span className={pillCls(pp)}>PP {pp}</span>
                      <span className="text-slate-600">·</span>
                      <span className={pillCls(mid)}>MID {mid}</span>
                      <span className="text-slate-600">·</span>
                      <span className={pillCls(dth)}>DTH {dth}</span>
                    </span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSide({ ...side, captainId: p.id });
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer shrink-0 ${
                    side.captainId === p.id
                      ? 'bg-[#22e56b] text-[#070d12]'
                      : 'bg-[#0d1720] text-slate-400'
                  }`}
                >
                  <Crown className="w-2.5 h-2.5 inline mr-0.5" />
                  {side.captainId === p.id ? 'C' : 'Capt'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Bench & Impact Subs ({side.impactSubs.length}/{MAX_IMPACT_SUBS})
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {bench.map((p) => {
              const isSub = side.impactSubs.includes(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => handleSwapClick(p.id)}
                  className={`px-2 py-1 rounded border text-[10px] flex items-center gap-1.5 cursor-pointer ${
                    swapSource === p.id
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : isSub
                      ? 'bg-[#22e56b]/15 border-[#22e56b]/50 text-[#22e56b]'
                      : 'bg-[#070d12] border-white/[0.08] text-slate-300'
                  }`}
                >
                  <span>
                    {p.name} ({p.role}{p.isOverseas ? ', OS' : ''})
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSub(p.id);
                    }}
                    className="px-1 rounded bg-black/40 text-[9px] font-bold cursor-pointer"
                  >
                    {isSub ? 'Sub✓' : '+Sub'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 px-4 py-6">
      <LiveMatchModal />

      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#22e56b]">
              EXHIBITION • ZERO IMPACT ON SEASON TABLE
            </div>
            <h1 className="font-display text-4xl text-white mt-0.5">
              QUICK MATCH SIMULATOR
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => handlePlay(true)}
              disabled={!valA.valid || !valB.valid}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] disabled:opacity-40 text-[#070d12] font-display text-lg tracking-wider cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-current" />
              INSTANT SIM
            </button>
            <button
              onClick={() => handlePlay(false)}
              disabled={!valA.valid || !valB.valid}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d1720] hover:bg-white/[0.08] disabled:opacity-40 border border-[#22e56b]/50 text-[#22e56b] font-display text-lg tracking-wider cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              WATCH LIVE
            </button>
          </div>
        </div>

        {/* Compact Conditions Strip */}
        <div className="cricket-turf rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#22e56b]">
              <Sliders className="w-3.5 h-3.5" />
              Match Conditions & Toss
            </div>
            <button
              onClick={handleRandomizeConditions}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-black/50 hover:bg-black/70 border border-white/15 text-[11px] font-bold text-white cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5 text-[#22e56b]" />
              Randomize Conditions
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                Venue
              </label>
              <select
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1.5 text-xs text-white"
              >
                {ACTIVE_FRANCHISES.map((f) => (
                  <option key={f.homeVenue} value={f.homeVenue}>
                    {f.venueCity} ({f.homeVenue})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                Pitch
              </label>
              <select
                value={pitch}
                onChange={(e) =>
                  setPitch(e.target.value as MatchConditions['pitch'])
                }
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1.5 text-xs text-white"
              >
                {(['Balanced', 'Green seamer', 'Dry turner', 'Flat deck'] as const).map(
                  (p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                <CloudSun className="w-3 h-3 inline mr-1" />
                Weather
              </label>
              <select
                value={weather}
                onChange={(e) =>
                  setWeather(e.target.value as MatchConditions['weather'])
                }
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1.5 text-xs text-white"
              >
                {(['Clear', 'Overcast', 'Hot & dry'] as const).map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                <Moon className="w-3 h-3 inline mr-1" />
                Time / Dew
              </label>
              <select
                value={timeSlot}
                onChange={(e) =>
                  setTimeSlot(e.target.value as MatchConditions['timeSlot'])
                }
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1.5 text-xs text-white"
              >
                <option value="Night • Dew">Night (Dew)</option>
                <option value="Day">Day</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                <Play className="w-3 h-3 inline mr-1" />
                Toss
              </label>
              <select
                value={tossChoice}
                onChange={(e) =>
                  setTossChoice(e.target.value as 'random' | 'A' | 'B')
                }
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1.5 text-xs text-white"
              >
                <option value="random">Random</option>
                <option value="A">{codeA} Bats First</option>
                <option value="B">{codeB} Bats First</option>
              </select>
            </div>
          </div>
        </div>

        {/* Team A vs Team B XI Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {renderSidePanel(
            `TEAM A • ${codeA}`,
            teamAId,
            handleSelectTeamA,
            sideA,
            setSideA,
            tacticA,
            setTacticA,
            swapSourceA,
            setSwapSourceA,
            valA
          )}
          {renderSidePanel(
            `TEAM B • ${codeB}`,
            teamBId,
            handleSelectTeamB,
            sideB,
            setSideB,
            tacticB,
            setTacticB,
            swapSourceB,
            setSwapSourceB,
            valB
          )}
        </div>
      </div>
    </div>
  );
}

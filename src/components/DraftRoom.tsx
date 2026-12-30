'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  Crown,
  Dices,
  Download,
  FastForward,
  Lock,
  LogOut,
  Play,
  Search,
  Shirt,
  Sliders,
  Unlock,
  X,
} from 'lucide-react';
import { ACTIVE_FRANCHISES, ALL_FRANCHISE_CODES } from '@/data/franchises';
import LiveMatchModal from '@/components/LiveMatchModal';
import {
  canDraftPlayer,
  computeSquadBalance,
  MAX_OVERSEAS_SQUAD,
  MAX_ROLLS_PER_PICK,
  SQUAD_SIZE,
} from '@/lib/engine/draft';
import { resolvePlayerPhaseSplits } from '@/lib/engine/simulate';
import { useGameStore } from '@/store/useGameStore';
import { PlayerSeason } from '@/types/player';

function getRoleSubLabel(p: PlayerSeason): string {
  if (p.role === 'WK') return 'WICKETKEEPER';
  if (p.role === 'AR') return 'ALL-ROUNDER';
  if (p.role === 'BOWL') return 'BOWLER';
  if (p.battingOrder === 'Opener') return 'OPENER';
  if (p.battingOrder === 'Top') return 'TOP ORDER';
  if (p.battingOrder === 'Finisher') return 'FINISHER';
  return 'MIDDLE ORDER';
}

function getRoleGlyph(p: PlayerSeason): string {
  if (p.role === 'WK') return 'WK';
  if (p.role === 'AR') return 'AR';
  if (p.role === 'BOWL') return 'B';
  if (p.battingOrder === 'Opener') return 'O';
  if (p.battingOrder === 'Top') return 'T';
  return 'M';
}

export default function DraftRoom() {
  const {
    config,
    currentPickIndex,
    rosters,
    draftedPlayerKeys,
    stumpVerseRollByUser,
    retriesByUser,
    onlineRoom,
    onlineFaceOff,
    getActiveDraftSlot,
    getEligiblePool,
    draftPlayer,
    autoDraftRemaining,
    rollForTurn,
    rerollStumpVerse,
    toggleHoldFranchise,
    toggleHoldSeason,
    setDifficulty,
    setCaptain,
    setPhase,
    setOnlineFaceOffVenue,
    startOnline1v1Match,
    leaveOnlineRoom,
  } = useGameStore();

  const [search, setSearch] = useState('');
  const [viewSlot, setViewSlot] = useState<1 | 2 | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [slotPreview, setSlotPreview] = useState<{
    franchiseCode: string;
    season: number;
  } | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [mobileTab, setMobileTab] = useState<'roll' | 'squad' | 'balance'>('roll');

  const turfCardRef = useRef<HTMLDivElement>(null);

  const activeSlot = getActiveDraftSlot();
  const isOnlineDraft = onlineRoom?.meta.status === 'drafting';
  const isMyTurn = !isOnlineDraft || activeSlot === onlineRoom.mySlot;
  const activeExp = activeSlot === 1 ? config.user1 : config.user2;
  const displaySlot = viewSlot ?? activeSlot;
  const displayExp = displaySlot === 1 ? config.user1 : config.user2;

  const activeRoster = rosters[activeExp.code];
  const displayRoster = rosters[displayExp.code];
  const activeRoll = stumpVerseRollByUser[activeSlot];
  const activeRetries = retriesByUser[activeSlot];

  const user1Count = rosters[config.user1.code]?.squad.length ?? 0;
  const user2Count = rosters[config.user2.code]?.squad.length ?? 0;
  const userPickNum = Math.min(
    SQUAD_SIZE,
    (activeRoster?.squad.length ?? 0) + 1
  );

  const pool = useMemo(() => getEligiblePool(), [getEligiblePool]);
  const lockedKeysSet = useMemo(
    () => new Set(draftedPlayerKeys),
    [draftedPlayerKeys]
  );

  const activeBalance = useMemo(
    () => computeSquadBalance(activeRoster?.squad ?? []),
    [activeRoster]
  );
  const displayBalance = useMemo(
    () => computeSquadBalance(displayRoster?.squad ?? []),
    [displayRoster]
  );

  const visiblePlayers = useMemo(() => {
    let list = pool;

    if (config.draftMode === 'stumpverse') {
      if (activeRoll) {
        list = list.filter(
          (p) =>
            p.franchiseCode === activeRoll.franchiseCode &&
            p.season === activeRoll.season
        );
      } else {
        list = [];
      }
    } else if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.franchiseCode.toLowerCase().includes(q) ||
          String(p.season).includes(q)
      );
    }

    return [...list]
      .sort((a, b) => b.ratings.overall - a.ratings.overall)
      .slice(0, 40);
  }, [pool, config.draftMode, activeRoll, search]);

  const handlePick = useCallback(
    (player: PlayerSeason) => {
      const res = draftPlayer(player.id);
      if (!res.ok && res.reason) {
        setErrorToast(res.reason);
        setTimeout(() => setErrorToast(null), 2500);
      } else {
        setViewSlot(null);
        setInspectedPlayerId(null);
      }
    },
    [draftPlayer]
  );

  const triggerSlotRoll = useCallback(() => {
    if (!isMyTurn || isRolling) return;
    if (activeRoll && activeRetries <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const executeRoll = () => {
      if (activeRoll) rerollStumpVerse();
      else rollForTurn();
    };

    if (prefersReduced) {
      executeRoll();
      return;
    }

    setIsRolling(true);
    let ticks = 0;
    const maxTicks = 7;
    const runTick = () => {
      ticks += 1;
      const randTeam =
        activeRoll?.holdFranchise
          ? activeRoll.franchiseCode
          : ALL_FRANCHISE_CODES[
              Math.floor(Math.random() * ALL_FRANCHISE_CODES.length)
            ];
      const randYear =
        activeRoll?.holdSeason
          ? activeRoll.season
          : 2008 + Math.floor(Math.random() * 19);
      setSlotPreview({ franchiseCode: randTeam, season: randYear });

      if (ticks < maxTicks) {
        setTimeout(runTick, 55 + ticks * 14);
      } else {
        executeRoll();
        setSlotPreview(null);
        setIsRolling(false);
      }
    };
    runTick();
  }, [isMyTurn, isRolling, activeRoll, activeRetries, rerollStumpVerse, rollForTurn]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isMyTurn) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if ((e.code === 'Space' || key === 'r') && config.draftMode === 'stumpverse') {
        e.preventDefault();
        triggerSlotRoll();
      } else if (key === 'h' && config.draftMode === 'stumpverse' && activeRoll) {
        e.preventDefault();
        toggleHoldFranchise();
      } else if (key === 'y' && config.draftMode === 'stumpverse' && activeRoll) {
        e.preventDefault();
        toggleHoldSeason();
      } else if (/^[1-9]$/.test(e.key) && !isRolling) {
        const idx = Number(e.key) - 1;
        const p = visiblePlayers[idx];
        if (p) {
          e.preventDefault();
          handlePick(p);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isMyTurn,
    config.draftMode,
    activeRoll,
    isRolling,
    visiblePlayers,
    triggerSlotRoll,
    toggleHoldFranchise,
    toggleHoldSeason,
    handlePick,
  ]);

  const handleExportFlexCard = async () => {
    if (!turfCardRef.current) return;
    setExportingPng(true);
    try {
      const url = await toPng(turfCardRef.current, {
        backgroundColor: '#070d12',
        pixelRatio: 2,
      });
      const a = document.createElement('a');
      a.download = `iplverse-${displayExp.code}-seed-${config.seed}.png`;
      a.href = url;
      a.click();
    } finally {
      setExportingPng(false);
    }
  };

  const isClassic = config.difficulty === 'classic';
  const squad = displayRoster?.squad ?? [];
  const captainPlayer =
    squad.find((p) => p.id === displayRoster?.captainId) ?? squad[0] ?? null;

  const attackStatusLine = useMemo(() => {
    if (displayBalance.canBowlCount === 0) return 'No bowlers yet.';
    if (displayBalance.canBowlCount < 5) {
      return '4th/5th option gap: +1.8 ER';
    }
    if (displayBalance.spinners < 1) {
      return 'Dew active · Spin grip -8%';
    }
    return 'Balanced attack.';
  }, [displayBalance]);

  const inspectedPlayer = inspectedPlayerId
    ? squad.find((p) => p.id === inspectedPlayerId) ?? null
    : null;

  const shownRoll = slotPreview ?? activeRoll;

  if (onlineRoom?.meta.status === 'face_off' && onlineFaceOff) {
    const hostRoster = rosters[config.user1.code];
    const guestRoster = rosters[config.user2.code];
    const hostXI = (hostRoster?.startingXI ?? [])
      .map((id) => hostRoster?.squad.find((p) => p.id === id))
      .filter((p): p is PlayerSeason => Boolean(p));
    const guestXI = (guestRoster?.startingXI ?? [])
      .map((id) => guestRoster?.squad.find((p) => p.id === id))
      .filter((p): p is PlayerSeason => Boolean(p));

    const avgRating = (list: PlayerSeason[], key: 'batting' | 'bowling') =>
      list.length > 0
        ? Math.round(
            list.reduce((acc, p) => acc + p.ratings[key], 0) / list.length
          )
        : 0;

    return (
      <div className="min-h-[calc(100vh-3.5rem)] text-slate-100 px-4 sm:px-8 py-8">
        <LiveMatchModal />
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#22e56b]">
                ONLINE 1V1 · ROOM {onlineRoom.code}
              </div>
              <h1 className="font-display text-4xl sm:text-5xl tracking-wide text-white uppercase">
                1V1 FACE-OFF
              </h1>
            </div>
            <button
              onClick={leaveOnlineRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold tracking-wider text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[1.5]" />
              LEAVE ROOM
            </button>
          </div>

          {!onlineRoom.opponentOnline && (
            <div className="text-xs text-amber-300 border border-amber-400/35 bg-amber-500/[0.06] rounded-md px-3.5 py-2">
              Opponent disconnected · waiting to reconnect...
            </div>
          )}

          {/* Venue & Pitch Strip */}
          <div className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                VENUE &amp; CONDITIONS
              </div>
              <div className="text-sm font-semibold text-white mt-0.5">
                {onlineFaceOff.venueName}{' '}
                <span className="text-slate-400 font-normal">
                  · {onlineFaceOff.conditions.pitch} ·{' '}
                  {onlineFaceOff.conditions.timeSlot}
                </span>
              </div>
            </div>

            {onlineRoom.role === 'host' && (
              <select
                value={onlineFaceOff.venueId}
                onChange={(e) => setOnlineFaceOffVenue(e.target.value)}
                className="bg-[#070d12] border border-white/[0.12] rounded-md px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-[#22e56b]"
              >
                {ACTIVE_FRANCHISES.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.homeVenue} ({f.pitchBias.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2-Column Host XI vs Guest XI */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                label: 'HOST XI',
                name: onlineRoom.meta.hostName,
                code: config.user1.code,
                xi: hostXI,
                captainId: hostRoster?.captainId,
                isYou: onlineRoom.mySlot === 1,
              },
              {
                label: 'GUEST XI',
                name: onlineRoom.meta.guestName ?? config.user2.name,
                code: config.user2.code,
                xi: guestXI,
                captainId: guestRoster?.captainId,
                isYou: onlineRoom.mySlot === 2,
              },
            ].map((side) => (
              <div
                key={side.label}
                className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      {side.label} {side.isYou ? '· YOU' : ''}
                    </div>
                    <div className="text-base font-bold text-white mt-0.5">
                      {side.name}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({side.code})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-right tabular-nums">
                    <div>
                      <div className="text-xs font-bold text-[#22e56b]">
                        {avgRating(side.xi, 'batting')}
                      </div>
                      <div className="text-[8px] font-bold uppercase text-slate-500">
                        BAT
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#f59e0b]">
                        {avgRating(side.xi, 'bowling')}
                      </div>
                      <div className="text-[8px] font-bold uppercase text-slate-500">
                        BWL
                      </div>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.05]">
                  {side.xi.map((p, idx) => {
                    const isCap = side.captainId === p.id;
                    return (
                      <div
                        key={p.id}
                        className="px-4 py-2 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-4 text-[10px] font-mono text-slate-500 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-white truncate">
                            {p.name}
                          </span>
                          {isCap && (
                            <span className="px-1 py-0.5 rounded bg-[#f59e0b] text-[#070d12] text-[9px] font-black">
                              C
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 tabular-nums">
                          {p.role} · {p.isOverseas ? 'OS' : 'IND'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
            <div className="text-xs text-slate-400">
              Deterministic seeded 20-over T20 · Synced live on both screens
            </div>
            {onlineRoom.role === 'host' ? (
              <button
                onClick={() => startOnline1v1Match()}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md btn-tactile-emerald font-display text-xl tracking-wider cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                START 1V1 MATCH
              </button>
            ) : (
              <div className="text-xs font-bold uppercase tracking-widest text-slate-300">
                Waiting for {onlineRoom.meta.hostName} to start the match...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] text-slate-100 px-4 sm:px-8 py-6 pb-20 lg:pb-8">
      {errorToast && (
        <div className="fixed bottom-16 lg:bottom-6 right-6 z-50 bg-[#ef4444] text-white px-4 py-2 rounded-md text-xs font-bold">
          {errorToast}
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        {isOnlineDraft && onlineRoom && !onlineRoom.opponentOnline && (
          <div className="text-xs text-amber-300 border border-amber-400/35 bg-amber-500/[0.06] rounded-md px-3.5 py-2">
            Opponent disconnected · waiting to reconnect...
          </div>
        )}

        {/* TOP DUAL-TURN HEADER BAR */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                LIVE DRAFT · PICK {userPickNum} OF {SQUAD_SIZE} (ROUND{' '}
                {Math.min(15, Math.floor(currentPickIndex / 2) + 1)}/15)
              </span>
              {isOnlineDraft && onlineRoom && (
                <span className="px-2 py-0.5 rounded border border-white/[0.08] bg-[#0d1720] text-[10px] font-mono font-bold tracking-wider text-slate-300">
                  ROOM {onlineRoom.code}
                </span>
              )}
            </div>

            <div className="inline-flex bg-[#0d1720] p-0.5 rounded-md border border-white/[0.08]">
              <button
                onClick={() => setDifficulty('classic')}
                className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer transition-snappy ${
                  isClassic
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Classic
              </button>
              <button
                onClick={() => setDifficulty('from_memory')}
                className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer transition-snappy ${
                  !isClassic
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                From memory
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Left Card: User 1 */}
            <button
              onClick={() => {
                setViewSlot(1);
                setInspectedPlayerId(null);
              }}
              className={`text-left rounded-md border p-3.5 transition-snappy cursor-pointer ${
                activeSlot === 1
                  ? 'border-[#22e56b]/60 bg-[#22e56b]/[0.05]'
                  : 'border-white/[0.08] bg-[#0d1720]/85 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                <span
                  className={
                    activeSlot === 1 ? 'text-[#22e56b]' : 'text-slate-400'
                  }
                >
                  {isOnlineDraft && onlineRoom
                    ? activeSlot === 1
                      ? onlineRoom.mySlot === 1
                        ? `YOUR TURN · ${activeRetries} ${activeRetries === 1 ? 'ROLL' : 'ROLLS'} LEFT`
                        : "OPPONENT'S TURN · CHOOSING..."
                      : onlineRoom.mySlot === 1
                      ? 'YOU · WAITING'
                      : 'HOST · WAITING'
                    : activeSlot === 1
                    ? 'CURRENT TURN · CHOOSING...'
                    : 'USER 1 · WAITING'}
                </span>
                <span className="text-slate-400 tabular-nums">
                  {user1Count}/{SQUAD_SIZE}
                </span>
              </div>
              <div className="font-semibold text-sm text-white mt-1">
                {isOnlineDraft && onlineRoom
                  ? onlineRoom.meta.hostName
                  : config.user1.name}{' '}
                <span className="text-slate-400 text-xs">
                  ({config.user1.code})
                </span>
              </div>
              <div className="mt-2.5 h-1 w-full bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-snappy ${
                    activeSlot === 1 ? 'bg-[#22e56b]' : 'bg-slate-500'
                  }`}
                  style={{ width: `${(user1Count / SQUAD_SIZE) * 100}%` }}
                />
              </div>
            </button>

            {/* Right Card: User 2 */}
            <button
              onClick={() => {
                setViewSlot(2);
                setInspectedPlayerId(null);
              }}
              className={`text-left rounded-md border p-3.5 transition-snappy cursor-pointer ${
                activeSlot === 2
                  ? 'border-[#22e56b]/60 bg-[#22e56b]/[0.05]'
                  : 'border-white/[0.08] bg-[#0d1720]/85 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                <span
                  className={
                    activeSlot === 2 ? 'text-[#22e56b]' : 'text-slate-400'
                  }
                >
                  {isOnlineDraft && onlineRoom
                    ? activeSlot === 2
                      ? onlineRoom.mySlot === 2
                        ? `YOUR TURN · ${activeRetries} ${activeRetries === 1 ? 'ROLL' : 'ROLLS'} LEFT`
                        : "OPPONENT'S TURN · CHOOSING..."
                      : onlineRoom.mySlot === 2
                      ? 'YOU · WAITING'
                      : 'GUEST · WAITING'
                    : activeSlot === 2
                    ? 'CURRENT TURN · CHOOSING...'
                    : 'USER 2 · WAITING'}
                </span>
                <span className="text-slate-400 tabular-nums">
                  {user2Count}/{SQUAD_SIZE}
                </span>
              </div>
              <div className="font-semibold text-sm text-white mt-1">
                {isOnlineDraft && onlineRoom
                  ? onlineRoom.meta.guestName ?? config.user2.name
                  : config.user2.name}{' '}
                <span className="text-slate-400 text-xs">
                  ({config.user2.code})
                </span>
              </div>
              <div className="mt-2.5 h-1 w-full bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-snappy ${
                    activeSlot === 2 ? 'bg-[#22e56b]' : 'bg-slate-500'
                  }`}
                  style={{ width: `${(user2Count / SQUAD_SIZE) * 100}%` }}
                />
              </div>
            </button>
          </div>
        </div>

        {/* 3-COLUMN RESTRAINED DRAFT STAGE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Rolled Team & Clean Player List */}
          <div
            className={`lg:col-span-4 space-y-3 ${
              mobileTab === 'roll' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* Minimal Rolled Team-Season Header + Compact Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-widest text-slate-300 tabular-nums">
                  {shownRoll
                    ? `${shownRoll.season} · ${shownRoll.franchiseCode}`
                    : 'OPEN POOL'}
                </div>
                {config.draftMode === 'stumpverse' && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 tabular-nums">
                    ROLLS: {activeRetries}/{MAX_ROLLS_PER_PICK}
                  </span>
                )}
              </div>

              {!isMyTurn && (
                <div className="px-3 py-2 rounded-md border border-white/[0.08] bg-[#0d1720]/85 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  OPPONENT&apos;S TURN · CHOOSING...
                </div>
              )}

              {config.draftMode === 'stumpverse' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={triggerSlotRoll}
                    disabled={
                      !isMyTurn ||
                      isRolling ||
                      (Boolean(activeRoll) && activeRetries <= 0)
                    }
                    className="px-4 py-1.5 rounded-md btn-tactile-emerald disabled:opacity-40 font-display text-lg tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <Dices
                      className={`w-4 h-4 stroke-[1.5] ${
                        isRolling ? 'animate-spin' : ''
                      }`}
                    />
                    {isRolling ? '...' : 'ROLL'}
                  </button>

                  <button
                    onClick={toggleHoldFranchise}
                    disabled={!isMyTurn || !activeRoll}
                    className={`px-2.5 py-1.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-snappy ${
                      activeRoll?.holdFranchise
                        ? 'bg-[#22e56b]/15 border-[#22e56b] text-[#22e56b]'
                        : 'bg-[#0d1720]/85 border-white/[0.08] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {activeRoll?.holdFranchise ? (
                      <Lock className="w-3 h-3 stroke-[1.5]" />
                    ) : (
                      <Unlock className="w-3 h-3 stroke-[1.5]" />
                    )}
                    HOLD TEAM
                  </button>

                  <button
                    onClick={toggleHoldSeason}
                    disabled={!isMyTurn || !activeRoll}
                    className={`px-2.5 py-1.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-snappy ${
                      activeRoll?.holdSeason
                        ? 'bg-[#22e56b]/15 border-[#22e56b] text-[#22e56b]'
                        : 'bg-[#0d1720]/85 border-white/[0.08] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {activeRoll?.holdSeason ? (
                      <Lock className="w-3 h-3 stroke-[1.5]" />
                    ) : (
                      <Unlock className="w-3 h-3 stroke-[1.5]" />
                    )}
                    HOLD YEAR
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 stroke-[1.5] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search player, team, year..."
                    className="w-full bg-[#0d1720]/85 border border-white/[0.08] rounded-md pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#22e56b]"
                  />
                </div>
              )}
            </div>

            {/* Single Clean Player List Container */}
            <div className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg divide-y divide-white/[0.05] max-h-[58vh] overflow-y-auto">
              {visiblePlayers.map((p, idx) => {
                const isTaken = lockedKeysSet.has(p.playerKey);
                const osBlocked =
                  !isTaken &&
                  p.isOverseas &&
                  activeBalance.overseasCount >= MAX_OVERSEAS_SQUAD;
                const check = canDraftPlayer(
                  activeRoster?.squad ?? [],
                  p,
                  lockedKeysSet
                );
                const glyph = getRoleGlyph(p);

                return (
                  <button
                    key={p.id}
                    disabled={!isMyTurn || !check.ok || isRolling}
                    onClick={() => handlePick(p)}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-snappy ${
                      isTaken || osBlocked || !isMyTurn
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:bg-white/[0.03] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[9px] font-bold text-slate-400 shrink-0">
                        {glyph}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {idx < 9 && (
                            <span className="text-[9px] font-mono text-slate-500">
                              {idx + 1}.
                            </span>
                          )}
                          <span className="font-semibold text-xs text-white truncate">
                            {p.name}
                          </span>
                        </div>
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                          {getRoleSubLabel(p)} ·{' '}
                          <span
                            className={
                              p.isOverseas ? 'text-amber-300' : 'text-slate-300'
                            }
                          >
                            {p.isOverseas ? 'OS' : 'IND'}
                          </span>
                          {config.draftMode === 'classic' &&
                            ` · ${p.franchiseCode} ${p.season}`}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-3">
                      {isTaken ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black stamp-taken animate-stamp-slap">
                          TAKEN
                        </span>
                      ) : osBlocked ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black stamp-oscap animate-stamp-slap">
                          OS CAP
                        </span>
                      ) : isClassic ? (
                        <div className="flex items-center gap-3 text-right tabular-nums">
                          <div>
                            <div className="text-xs font-bold text-[#22e56b] leading-none">
                              {p.ratings.batting}
                            </div>
                            <div className="text-[8px] font-bold uppercase text-slate-500 mt-0.5">
                              BAT
                            </div>
                          </div>
                          <div>
                            <div className="text-xs font-bold text-[#f59e0b] leading-none">
                              {p.role === 'BAT' || p.role === 'WK'
                                ? '—'
                                : p.ratings.bowling}
                            </div>
                            <div className="text-[8px] font-bold uppercase text-slate-500 mt-0.5">
                              BOWL
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-500">
                          Pick
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER COLUMN: Clean 3x5 Striped Turf Grid */}
          <div
            className={`lg:col-span-5 space-y-2.5 ${
              mobileTab === 'squad' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-300 tabular-nums">
                YOUR SQUAD · {squad.length}/{SQUAD_SIZE}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                VIEWING: {displayExp.code}
              </span>
            </div>

            <div
              ref={turfCardRef}
              className="cricket-turf rounded-lg p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: SQUAD_SIZE }, (_, idx) => {
                  const p = squad[idx];
                  if (!p) {
                    return (
                      <div
                        key={idx}
                        className="h-24 rounded-md border border-dashed border-white/15 bg-black/20 flex flex-col items-center justify-between py-2.5 text-white/20"
                      >
                        <div />
                        <Shirt className="w-5 h-5 stroke-[1.25]" />
                        <span className="font-mono text-[10px] text-white/35 tabular-nums">
                          {idx + 1}
                        </span>
                      </div>
                    );
                  }

                  const isCap = captainPlayer?.id === p.id;
                  const isLegend =
                    isClassic &&
                    (p.ratings.batting >= 92 || p.ratings.bowling >= 92);

                  return (
                    <button
                      key={p.id}
                      onClick={() =>
                        setInspectedPlayerId(
                          inspectedPlayerId === p.id ? null : p.id
                        )
                      }
                      className={`h-24 rounded-md border bg-[#070d12]/90 p-2 flex flex-col justify-between text-left cursor-pointer transition-snappy animate-card-slam ${
                        inspectedPlayerId === p.id
                          ? 'ring-2 ring-white border-white'
                          : isLegend
                          ? 'legend-card'
                          : 'border-[#22e56b]/45 hover:border-[#22e56b]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[9px] font-bold w-full">
                        <span className="flex items-center gap-1">
                          <span className="text-slate-400 tabular-nums">
                            {idx + 1}
                          </span>
                          {isCap && (
                            <span className="px-1 rounded bg-[#f59e0b] text-[#070d12] font-black">
                              C
                            </span>
                          )}
                        </span>
                        <span className="text-slate-400 uppercase">
                          {p.role}
                        </span>
                      </div>

                      <div className="font-semibold text-[11px] text-white leading-tight line-clamp-2 w-full">
                        {p.name}
                      </div>

                      <div className="flex items-center justify-between text-[9px] font-semibold w-full">
                        <span className="text-slate-400">
                          {p.franchiseCode} {p.season}
                        </span>
                        {isClassic && (
                          <span className="text-[#22e56b] font-bold tabular-nums">
                            {p.ratings.batting}/
                            {p.role === 'BAT' || p.role === 'WK'
                              ? '—'
                              : p.ratings.bowling}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtle Actions Tucked Cleanly Underneath */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2">
                {!isOnlineDraft && (
                  <button
                    onClick={autoDraftRemaining}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d1720]/85 hover:bg-white/[0.06] border border-white/[0.08] text-[10px] font-bold text-slate-300 cursor-pointer"
                  >
                    <FastForward className="w-3 h-3 text-[#22e56b] stroke-[1.5]" />
                    AUTO-PICK REST
                  </button>
                )}
                <button
                  onClick={() => setPhase('xi_builder')}
                  disabled={squad.length < 11}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d1720]/85 hover:bg-white/[0.06] disabled:opacity-40 border border-white/[0.08] text-[10px] font-bold text-slate-300 cursor-pointer"
                >
                  <Sliders className="w-3 h-3 text-[#22e56b] stroke-[1.5]" />
                  PREVIEW MATCHDAY XI
                </button>
                <button
                  onClick={handleExportFlexCard}
                  disabled={exportingPng || squad.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d1720]/85 hover:bg-white/[0.06] disabled:opacity-40 border border-white/[0.08] text-[10px] font-bold text-slate-300 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-amber-400 stroke-[1.5]" />
                  {exportingPng ? 'SAVING...' : 'PNG'}
                </button>
              </div>
            </div>

            {/* Click-to-Inspect Drawer */}
            {inspectedPlayer && (() => {
              const sp = resolvePlayerPhaseSplits(inspectedPlayer);
              const isCap = captainPlayer?.id === inspectedPlayer.id;
              return (
                <div className="bg-[#0d1720] border border-[#22e56b]/45 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 transition-snappy">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-white">
                      {inspectedPlayer.name}{' '}
                      <span className="text-[10px] text-slate-400 font-normal uppercase">
                        · {inspectedPlayer.battingHand} ·{' '}
                        {inspectedPlayer.bowlingStyle}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold tabular-nums space-x-2">
                      <span className="text-slate-400">BAT</span>
                      <span className="text-[#22e56b]">PP {sp.ppBat}</span>
                      <span className="text-slate-300">MID {sp.midBat}</span>
                      <span className="text-amber-300">DTH {sp.deathBat}</span>
                      <span className="text-slate-600">|</span>
                      <span className="text-slate-400">BWL</span>
                      <span className="text-[#22e56b]">PP {sp.ppBowl}</span>
                      <span className="text-slate-300">MID {sp.midBowl}</span>
                      <span className="text-amber-300">DTH {sp.deathBowl}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setCaptain(displayExp.code, inspectedPlayer.id)
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        isCap
                          ? 'bg-[#f59e0b] text-[#070d12]'
                          : 'bg-[#22e56b] text-[#070d12]'
                      }`}
                    >
                      <Crown className="w-3 h-3 stroke-[1.5]" />
                      {isCap ? 'Captain (C)' : 'Set Captain'}
                    </button>
                    <button
                      onClick={() => setInspectedPlayerId(null)}
                      className="p-1 rounded bg-[#070d12] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5 stroke-[1.5]" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* RIGHT COLUMN: Open Typographic SQUAD BALANCE (No Nested Boxes) */}
          <div
            className={`lg:col-span-3 space-y-5 ${
              mobileTab === 'balance' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-widest text-slate-300">
              SQUAD BALANCE
            </div>

            <div className="grid grid-cols-2 gap-y-6 gap-x-4 pt-1">
              {[
                { label: 'KEEPERS', val: displayBalance.keepers },
                { label: 'BATTERS', val: displayBalance.batters },
                { label: 'ALL-ROUNDERS', val: displayBalance.allRounders },
                { label: 'BOWLERS (FRONTLINE)', val: displayBalance.bowlers },
              ].map((stat) => (
                <div key={stat.label} className="space-y-1">
                  <div className="text-2xl sm:text-3xl font-bold text-white leading-none tabular-nums">
                    {stat.val}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-white/[0.08] pt-4 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                <span className="text-slate-300">ATTACK</span>
                <span className="text-slate-400 tabular-nums">
                  {displayBalance.canBowlCount} can bowl
                </span>
              </div>
              <div className="text-xs text-slate-400">{attackStatusLine}</div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22e56b]" />
                  Draft players to read your balance.
                </span>
                <span className="tabular-nums font-bold text-slate-300">
                  OS {displayBalance.overseasCount}/{MAX_OVERSEAS_SQUAD}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Dock (< 1024px) */}
      <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#0a1219]/95 backdrop-blur border-t border-white/[0.08] grid grid-cols-3 p-1.5 gap-1.5">
        {[
          { id: 'roll' as const, label: 'ROLL' },
          { id: 'squad' as const, label: `SQUAD (${squad.length}/15)` },
          { id: 'balance' as const, label: 'BALANCE' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setMobileTab(t.id)}
            className={`py-2.5 rounded-md font-display text-sm tracking-wider cursor-pointer ${
              mobileTab === t.id
                ? 'bg-[#22e56b] text-[#070d12]'
                : 'bg-[#0d1720] text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

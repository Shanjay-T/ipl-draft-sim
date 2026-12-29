'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toPng } from 'html-to-image';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  CloudSun,
  Crown,
  Download,
  GripVertical,
  Moon,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  computeDraftGrade,
  validateMatchdaySheet,
} from '@/lib/engine/draft';
import { resolvePlayerPhaseSplits } from '@/lib/engine/simulate';
import { useGameStore } from '@/store/useGameStore';
import { PlayerSeason } from '@/types/player';
import { MatchTactic } from '@/types/tournament';

function getBowlShortTag(style: string): string | null {
  if (!style || style === 'None') return null;
  if (style.includes('Off-break')) return 'OFF';
  if (style.includes('Leg-break')) return 'LEG';
  if (style.includes('Slow left-arm') || style.includes('Left-arm wrist')) return 'LAO';
  return 'PACE';
}

function HeatText({ label, val }: { label: string; val: number }) {
  const cls =
    val >= 85
      ? 'text-[#22e56b]'
      : val >= 70
      ? 'text-slate-300'
      : 'text-amber-400';
  return (
    <span className={`text-[9px] font-bold tabular-nums uppercase ${cls}`}>
      {label} {val}
    </span>
  );
}

function SortableXIItem({
  player,
  index,
  total,
  isCaptain,
  isFromMemory,
  onMoveUp,
  onMoveDown,
  onSetCaptain,
  onRemove,
}: {
  player: PlayerSeason;
  index: number;
  total: number;
  isCaptain: boolean;
  isFromMemory: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onSetCaptain: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: player.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const bowlTag = getBowlShortTag(player.bowlingStyle);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#070d12] border border-white/[0.08] hover:border-white/20"
    >
      <div className="flex items-center gap-2 min-w-0">
        <button
          {...attributes}
          {...listeners}
          className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing"
          title="Drag to reorder batting position"
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <div className="flex flex-col gap-0.5">
          <button
            onClick={onMoveUp}
            disabled={index === 0}
            className="text-slate-500 hover:text-[#22e56b] disabled:opacity-20 cursor-pointer"
            title="Move up"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            onClick={onMoveDown}
            disabled={index === total - 1}
            className="text-slate-500 hover:text-[#22e56b] disabled:opacity-20 cursor-pointer"
            title="Move down"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
        </div>
        <span className="w-5 text-xs font-extrabold text-[#22e56b] tabular-nums">
          {index + 1}.
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-xs text-white truncate">
              {player.name}
            </span>
            <span className="text-[9px] font-bold uppercase text-slate-400">
              {player.battingHand}
              {bowlTag ? ` | ${bowlTag}` : ''}
              {player.isOverseas ? ' · OS' : ''}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
            <span>
              {player.role} · {player.franchiseCode} {player.season}
            </span>
            {!isFromMemory && (() => {
              const sp = resolvePlayerPhaseSplits(player);
              const isBowler = player.role === 'BOWL';
              const pp = isBowler ? sp.ppBowl : sp.ppBat;
              const mid = isBowler ? sp.midBowl : sp.midBat;
              const dth = isBowler ? sp.deathBowl : sp.deathBat;
              return (
                <span className="inline-flex items-center gap-1">
                  <span className="text-slate-600">|</span>
                  <HeatText label="PP" val={pp} />
                  <span className="text-slate-600">·</span>
                  <HeatText label="MID" val={mid} />
                  <span className="text-slate-600">·</span>
                  <HeatText label="DTH" val={dth} />
                </span>
              );
            })()}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onSetCaptain}
          className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
            isCaptain
              ? 'bg-[#22e56b] text-[#070d12] border-[#22e56b]'
              : 'bg-[#0d1720] text-slate-400 border-white/[0.08] hover:text-white'
          }`}
        >
          <Crown className="w-3 h-3 inline mr-0.5" />
          {isCaptain ? 'C' : 'Capt'}
        </button>
        <button
          onClick={onRemove}
          className="px-2 py-1 rounded bg-[#0d1720] hover:bg-rose-500/20 hover:text-rose-300 text-slate-400 text-[10px] font-semibold border border-white/[0.08] cursor-pointer"
        >
          Out
        </button>
      </div>
    </div>
  );
}

export default function SquadXIBuilder() {
  const {
    config,
    rosters,
    schedule,
    pendingMatchId,
    activePrepSlot,
    prepQueueSlots,
    userTactics,
    updateStartingXI,
    toggleImpactSub,
    setCaptain,
    setUserTactic,
    autoFillXI,
    advancePrepOrStart,
  } = useGameStore();

  const cardRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const activeExp = activePrepSlot === 1 ? config.user1 : config.user2;
  const activeCode = activeExp.code;
  const roster = rosters[activeCode];
  const isFromMemory = config.difficulty === 'from_memory';
  const tactic = userTactics[activeCode] ?? 'normal';

  const hasNextUser =
    prepQueueSlots.indexOf(activePrepSlot) + 1 < prepQueueSlots.length;

  const nextMatch = useMemo(() => {
    if (pendingMatchId) {
      return schedule.find((m) => m.id === pendingMatchId) ?? schedule[0];
    }
    return schedule.find(
      (m) =>
        m.status === 'scheduled' &&
        (m.homeTeam === activeCode || m.awayTeam === activeCode)
    );
  }, [schedule, pendingMatchId, activeCode]);

  const conditions = nextMatch?.conditions ?? {
    pitch:
      activeExp.pitchBias === 'spin'
        ? 'Dry turner'
        : activeExp.pitchBias === 'pace'
        ? 'Green seamer'
        : 'Balanced',
    weather: 'Clear',
    timeSlot: 'Night • Dew',
  };

  const playerMap = useMemo(
    () => new Map((roster?.squad ?? []).map((p) => [p.id, p])),
    [roster]
  );

  const xiPlayers = useMemo(
    () =>
      (roster?.startingXI ?? [])
        .map((id) => playerMap.get(id))
        .filter((p): p is PlayerSeason => Boolean(p)),
    [roster, playerMap]
  );

  const benchPlayers = useMemo(
    () =>
      (roster?.squad ?? []).filter(
        (p) => !(roster?.startingXI ?? []).includes(p.id)
      ),
    [roster]
  );

  const validation = useMemo(
    () =>
      validateMatchdaySheet(
        roster?.squad ?? [],
        roster?.startingXI ?? [],
        roster?.impactSubs ?? []
      ),
    [roster]
  );

  const grade = useMemo(
    () =>
      roster
        ? computeDraftGrade(roster)
        : {
            grade: 'C' as const,
            overallAvg: 0,
            topOrder: 0,
            middleOrder: 0,
            finisher: 0,
            ppBowling: 0,
            deathBowling: 0,
          },
    [roster]
  );

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !roster) return;
    const oldIdx = roster.startingXI.indexOf(String(active.id));
    const newIdx = roster.startingXI.indexOf(String(over.id));
    if (oldIdx !== -1 && newIdx !== -1) {
      updateStartingXI(activeCode, arrayMove(roster.startingXI, oldIdx, newIdx));
    }
  };

  const handleExportPng = async () => {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        backgroundColor: '#070d12',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `${activeCode}-stumpipl-xi.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setExporting(false);
    }
  };

  if (!roster) return null;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 px-4 py-6">
      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded font-black text-xs text-[#070d12]"
                style={{ backgroundColor: activeExp.primaryColor }}
              >
                PLAYER {activePrepSlot} • {activeCode}
              </span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                MATCHDAY TEAM SHEET • {activeExp.name}
              </span>
            </div>
            <h1 className="font-display text-4xl text-white mt-1">
              LOCK YOUR XI & IMPACT SUBS
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => autoFillXI(activeCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.1] text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#22e56b]" />
              Auto-Pick XI
            </button>
            <button
              onClick={handleExportPng}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.1] text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              {exporting ? 'Exporting...' : 'Export XI PNG'}
            </button>
            <button
              onClick={advancePrepOrStart}
              disabled={!validation.valid}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] disabled:opacity-40 text-[#070d12] font-display text-lg tracking-wider cursor-pointer"
            >
              {hasNextUser
                ? 'LOCK & PASS TO PLAYER 2'
                : pendingMatchId
                ? 'PLAY MATCH'
                : 'ENTER 12-TEAM SEASON'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Pitch Visual + Conditions + Tactics */}
        <div className="cricket-turf rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {nextMatch && (
                <span className="px-2.5 py-1 rounded bg-black/50 border border-white/15 font-extrabold text-white">
                  NEXT: {nextMatch.homeTeam} vs {nextMatch.awayTeam} ({nextMatch.venue})
                </span>
              )}
              <span className="px-2.5 py-1 rounded bg-black/40 border border-white/10 text-amber-300 font-bold">
                Pitch: {conditions.pitch}
              </span>
              <span className="px-2.5 py-1 rounded bg-black/40 border border-white/10 text-sky-300 font-bold inline-flex items-center gap-1">
                <CloudSun className="w-3.5 h-3.5" /> {conditions.weather}
              </span>
              <span className="px-2.5 py-1 rounded bg-black/40 border border-white/10 text-emerald-300 font-bold inline-flex items-center gap-1">
                <Moon className="w-3.5 h-3.5" /> {conditions.timeSlot}
              </span>
            </div>

            <div className="flex items-center gap-1 bg-black/50 p-1 rounded-lg border border-white/10">
              <span className="text-[10px] font-bold text-slate-400 px-2 uppercase">
                Tactics:
              </span>
              {(['attacking', 'normal', 'defensive'] as MatchTactic[]).map(
                (t) => (
                  <button
                    key={t}
                    onClick={() => setUserTactic(activeCode, t)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold capitalize cursor-pointer ${
                      tactic === t
                        ? 'bg-[#22e56b] text-[#070d12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="relative h-12 rounded-lg border border-white/15 bg-black/25 flex items-center justify-center px-6">
            <div className="w-full max-w-2xl h-6 rounded pitch-strip relative flex items-center justify-between px-3">
              <div className="w-0.5 h-full bg-white/70" />
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-900/80">
                22 YARDS • {conditions.pitch.toUpperCase()}
              </div>
              <div className="w-0.5 h-full bg-white/70" />
            </div>
          </div>
        </div>

        {/* Validation Banner */}
        {!validation.valid ? (
          <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {validation.errors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-[#22e56b]/10 border border-[#22e56b]/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#22e56b]">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              Matchday Sheet Valid ({validation.overseasInXI}/4 OS in XI • {roster.impactSubs.length}/4 Impact Subs locked)
            </div>
            {validation.overseasInXI === 4 && (
              <span className="px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold">
                4 OS in XI — Impact Player MUST be Indian
              </span>
            )}
          </div>
        )}

        {/* Two Clean Lists + Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-white">
                STARTING XI ({xiPlayers.length}/11)
              </h2>
              <span className="text-[11px] font-bold text-slate-400">
                OS: {validation.overseasInXI}/4
              </span>
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={roster.startingXI}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-1.5">
                  {xiPlayers.map((p, idx) => (
                    <SortableXIItem
                      key={p.id}
                      player={p}
                      index={idx}
                      total={xiPlayers.length}
                      isCaptain={roster.captainId === p.id}
                      isFromMemory={isFromMemory}
                      onMoveUp={() =>
                        idx > 0 &&
                        updateStartingXI(
                          activeCode,
                          arrayMove(roster.startingXI, idx, idx - 1)
                        )
                      }
                      onMoveDown={() =>
                        idx < xiPlayers.length - 1 &&
                        updateStartingXI(
                          activeCode,
                          arrayMove(roster.startingXI, idx, idx + 1)
                        )
                      }
                      onSetCaptain={() => setCaptain(activeCode, p.id)}
                      onRemove={() =>
                        updateStartingXI(
                          activeCode,
                          roster.startingXI.filter((id) => id !== p.id)
                        )
                      }
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>

          <div className="lg:col-span-4 bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-white">
                IMPACT SUBS ({roster.impactSubs.length}/4)
              </h2>
              <span className="text-[11px] text-slate-400">
                Up to 4 from bench
              </span>
            </div>

            <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
              {benchPlayers.map((p) => {
                const isSub = roster.impactSubs.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                      isSub
                        ? 'bg-[#22e56b]/10 border-[#22e56b]/50'
                        : 'bg-[#070d12] border-white/[0.08]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {p.name}{' '}
                        {p.isOverseas && (
                          <span className="text-[9px] text-purple-300">(OS)</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.role} • {p.franchiseCode} {p.season}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => toggleImpactSub(activeCode, p.id)}
                        className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                          isSub
                            ? 'bg-[#22e56b] text-[#070d12]'
                            : 'bg-[#0d1720] text-slate-300 border border-white/[0.08]'
                        }`}
                      >
                        {isSub ? 'Sub ✓' : '+ Sub'}
                      </button>
                      {roster.startingXI.length < 11 && (
                        <button
                          onClick={() =>
                            updateStartingXI(activeCode, [
                              ...roster.startingXI,
                              p.id,
                            ])
                          }
                          className="p-1 rounded bg-[#22e56b]/20 text-[#22e56b] cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-3">
            <div ref={cardRef} className="cricket-turf rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/15 pb-2">
                <div>
                  <div className="text-[9px] font-bold tracking-widest text-[#22e56b] uppercase">
                    STUMPIPL • MATCHDAY XI
                  </div>
                  <div className="font-display text-2xl text-white">
                    {activeCode}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] text-slate-300 uppercase">GRADE</div>
                  <div className="font-display text-2xl text-[#22e56b]">
                    {grade.grade}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                {xiPlayers.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-black/40 border border-white/10"
                  >
                    <span className="truncate font-semibold text-white">
                      {i + 1}. {p.name}
                      {roster.captainId === p.id ? ' (C)' : ''}
                    </span>
                    <span className="text-[9px] text-slate-400 shrink-0 ml-2">
                      {p.franchiseCode} {p.season}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

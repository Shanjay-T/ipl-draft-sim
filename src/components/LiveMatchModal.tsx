'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  FastForward,
  Pause,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import { getFranchiseColor } from '@/data/franchises';
import { canUseImpactSub } from '@/lib/engine/matchSim';
import { formatOvers } from '@/lib/engine/standings';
import { useGameStore } from '@/store/useGameStore';
import { MatchTactic, TeamCode } from '@/types/tournament';

type FlowSpeed = '1x' | '2x';

export default function LiveMatchModal() {
  const {
    config,
    liveMatch: seasonLiveMatch,
    quickLiveMatch,
    onlineMatchLive,
    onlineRoom,
    onlineFaceOff,
    rosters: seasonRosters,
    closeLiveMatch,
    closeQuickMatch,
    closeOnlineMatch,
    requestOnlineRematch,
    acceptOnlineRematch,
    declineOnlineRematch,
    leaveOnlineRoom,
    stepLiveBall,
    stepLiveOver,
    finishLiveMatch,
    setLiveTactic,
    applyLiveImpactSub,
  } = useGameStore();

  const isOnline1v1 = Boolean(onlineMatchLive);
  const isQuickMatch = Boolean(quickLiveMatch) && !isOnline1v1;
  const liveMatch = onlineMatchLive ?? quickLiveMatch ?? seasonLiveMatch;
  const rosters = liveMatch?.rosters ?? seasonRosters;
  const handleClose = isOnline1v1
    ? closeOnlineMatch
    : isQuickMatch
    ? closeQuickMatch
    : closeLiveMatch;

  const [pausedMatchId, setPausedMatchId] = useState<string | null>(null);
  const [speed, setSpeed] = useState<FlowSpeed>('1x');
  const [showImpactModal, setShowImpactModal] = useState(false);
  const [selectedIn, setSelectedIn] = useState<string>('');
  const [selectedOut, setSelectedOut] = useState<string>('');
  const [subError, setSubError] = useState<string | null>(null);
  const [activeUserTeam, setActiveUserTeam] = useState<TeamCode | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const customColors = useMemo(
    () => ({
      [config.user1.code]: config.user1.primaryColor,
      [config.user2.code]: config.user2.primaryColor,
    }),
    [config.user1, config.user2]
  );

  // Auto-starts Broadcast Flow when an incomplete match opens; tracks pause per matchId
  const matchId = liveMatch?.match.id ?? null;
  const isPlaying = Boolean(
    liveMatch && !liveMatch.isComplete && pausedMatchId !== matchId
  );

  // Dynamic Variable-Pace Recursive setTimeout Loop
  const lastBall = liveMatch?.ballLog[liveMatch.ballLog.length - 1];
  const ballLogLen = liveMatch?.ballLog.length ?? 0;

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!liveMatch || liveMatch.isComplete || !isPlaying || showImpactModal) {
      return;
    }

    const inn =
      liveMatch.currentInnings === 1
        ? liveMatch.innings1
        : liveMatch.innings2 ?? liveMatch.innings1;

    const scale = speed === '2x' ? 0.5 : 1;
    let delay = 250 * scale;

    if (lastBall) {
      const strikerRuns = inn.batters[lastBall.strikerId]?.runs ?? 0;
      const crossedMilestone =
        (strikerRuns >= 50 && strikerRuns - lastBall.runs < 50) ||
        (strikerRuns >= 100 && strikerRuns - lastBall.runs < 100);

      const isFinalOver = Math.floor(inn.legalBalls / 6) === 19;
      const isTightFinalOver =
        isFinalOver &&
        liveMatch.currentInnings === 2 &&
        liveMatch.target !== null &&
        liveMatch.target - inn.runs <= 24 &&
        inn.wickets < 10;

      const isCloseDeathChase =
        liveMatch.currentInnings === 2 &&
        inn.legalBalls >= 102 &&
        liveMatch.target !== null &&
        liveMatch.target - inn.runs <= 48;

      if (isFinalOver) {
        const ballInOver = inn.legalBalls % 6;
        if (lastBall.isWicket) {
          delay = 2600 * scale;
        } else if (lastBall.runs === 6) {
          delay = 1400 * scale;
        } else if (isTightFinalOver) {
          if (ballInOver === 5) {
            delay = 2200 * scale;
          } else if (ballInOver >= 3) {
            delay = 1600 * scale;
          } else {
            delay = 1200 * scale;
          }
        } else if (lastBall.runs === 4) {
          delay = 1200 * scale;
        } else {
          delay = 850 * scale;
        }
      } else if (lastBall.isWicket) {
        delay = 1950 * scale;
      } else if (lastBall.runs === 6) {
        delay = 750 * scale;
      } else if (lastBall.runs === 4) {
        delay = 550 * scale;
      } else if (
        crossedMilestone ||
        (inn.legalBalls > 0 && inn.legalBalls % 6 === 0)
      ) {
        delay = 900 * scale;
      } else if (isCloseDeathChase) {
        delay = 490 * scale;
      }
    }

    timerRef.current = setTimeout(() => {
      stepLiveBall();
    }, delay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    liveMatch,
    ballLogLen,
    lastBall,
    isPlaying,
    speed,
    showImpactModal,
    stepLiveBall,
  ]);

  const wormData = useMemo(() => {
    if (!liveMatch) return [];
    const maxOvers = Math.max(
      liveMatch.innings1.overByOverRuns.length,
      liveMatch.innings2?.overByOverRuns.length ?? 0,
      1
    );
    const rows = [];
    for (let i = 0; i < maxOvers; i++) {
      rows.push({
        over: i + 1,
        [liveMatch.innings1.battingTeam]:
          liveMatch.innings1.overByOverRuns[i] ?? null,
        ...(liveMatch.innings2
          ? {
              [liveMatch.innings2.battingTeam]:
                liveMatch.innings2.overByOverRuns[i] ?? null,
            }
          : {}),
      });
    }
    return rows;
  }, [liveMatch]);

  const manhattanData = useMemo(() => {
    if (!liveMatch) return [];
    const innActive =
      liveMatch.currentInnings === 1
        ? liveMatch.innings1
        : liveMatch.innings2 ?? liveMatch.innings1;
    const overs = innActive.overByOverRuns;
    return overs.map((cum, idx) => {
      const prev = idx > 0 ? overs[idx - 1] : 0;
      const wicketsInOver = liveMatch.ballLog.filter(
        (b) =>
          b.innings === liveMatch.currentInnings &&
          b.over === idx &&
          b.isWicket
      ).length;
      return {
        over: idx + 1,
        runs: Math.max(0, cum - prev),
        wickets: wicketsInOver,
      };
    });
  }, [liveMatch]);

  if (!liveMatch) return null;

  const inn =
    liveMatch.currentInnings === 1
      ? liveMatch.innings1
      : liveMatch.innings2 ?? liveMatch.innings1;

  const currentOverIndex = Math.floor(inn.legalBalls / 6);
  const isFinalOver = currentOverIndex === 19 && !liveMatch.isComplete;
  const runsNeededFinal =
    liveMatch.currentInnings === 2 && liveMatch.target !== null
      ? Math.max(0, liveMatch.target - inn.runs)
      : null;
  const ballsLeftFinal = Math.max(0, 120 - inn.legalBalls);
  const nextBallSlotIdx = inn.legalBalls % 6;

  const currentOverBalls = liveMatch.ballLog
    .filter(
      (b) =>
        b.innings === liveMatch.currentInnings &&
        b.over ===
          (inn.legalBalls > 0 && inn.legalBalls % 6 === 0
            ? currentOverIndex - 1
            : currentOverIndex)
    )
    .slice(-6);

  const userTeamsInMatch = isQuickMatch
    ? [liveMatch.match.homeTeam, liveMatch.match.awayTeam]
    : [config.user1.code, config.user2.code].filter(
        (code) =>
          liveMatch.match.homeTeam === code || liveMatch.match.awayTeam === code
      );
  const controlledTeam =
    activeUserTeam && userTeamsInMatch.includes(activeUserTeam)
      ? activeUserTeam
      : userTeamsInMatch[0] ?? null;

  const controlledRoster = controlledTeam ? rosters[controlledTeam] : null;
  const userOverseasInXI = controlledRoster
    ? controlledRoster.startingXI.filter(
        (id) => liveMatch.playerMap[id]?.isOverseas
      ).length
    : 0;

  const homeProb = liveMatch.winProbHome;
  const awayProb = 100 - homeProb;

  const topBatters = (innState: typeof liveMatch.innings1) =>
    Object.values(innState.batters)
      .filter((b) => b.didBat)
      .sort((a, b) => b.runs - a.runs)
      .slice(0, 5);

  const topBowlers = (innState: typeof liveMatch.innings1) =>
    Object.values(innState.bowlers)
      .filter((b) => b.fairDeliveries > 0)
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
      .slice(0, 5);

  const handleConfirmSub = () => {
    if (!controlledTeam || !selectedIn || !selectedOut) return;
    const res = applyLiveImpactSub(controlledTeam, selectedIn, selectedOut);
    if (!res.ok) {
      setSubError(res.reason ?? 'Cannot apply Impact Sub.');
    } else {
      setSubError(null);
      setShowImpactModal(false);
    }
  };

  const handleSkipToDeath = () => {
    if (matchId) setPausedMatchId(matchId);
    let guard = 0;
    while (guard < 16) {
      guard++;
      const curr =
        useGameStore.getState().onlineMatchLive ??
        useGameStore.getState().quickLiveMatch ??
        useGameStore.getState().liveMatch;
      if (!curr || curr.isComplete) break;
      const activeInn =
        curr.currentInnings === 1 ? curr.innings1 : curr.innings2 ?? curr.innings1;
      if (activeInn.legalBalls >= 90) break; // Over 15.0 -> entering Over 16
      stepLiveOver();
    }
  };

  const isFourFlash = lastBall?.runs === 4;
  const isSixPop = lastBall?.runs === 6;
  const isWicketEvent = Boolean(lastBall?.isWicket);
  const fowBatter = isWicketEvent && lastBall
    ? inn.batters[lastBall.strikerId] ??
      liveMatch.innings1.batters[lastBall.strikerId]
    : null;
  const fowBowler = isWicketEvent && lastBall
    ? liveMatch.playerMap[lastBall.bowlerId]
    : null;
  const newBatter = isWicketEvent && inn.strikerId
    ? liveMatch.playerMap[inn.strikerId]
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
      <div className="bg-[#0d1720] border border-white/[0.12] rounded-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Top Broadcast Header */}
        <div className="sticky top-0 z-10 bg-[#0a1219]/95 border-b border-white/[0.08] px-5 py-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#22e56b] font-bold flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  liveMatch.isComplete
                    ? 'bg-slate-400'
                    : isPlaying
                    ? 'bg-[#ef4444]'
                    : 'bg-amber-400'
                }`}
              />
              {isOnline1v1 && onlineRoom ? (
                <span className="px-2 py-0.5 rounded bg-[#22e56b]/15 border border-[#22e56b]/50 text-[#22e56b] text-[10px] font-black tracking-wider">
                  LIVE 1V1 · {onlineRoom.code}
                </span>
              ) : null}
              {liveMatch.isComplete ? 'FINAL' : isPlaying ? 'LIVE BROADCAST' : 'PAUSED'} ·{' '}
              {!isOnline1v1 && `Match ${liveMatch.match.matchNumber} · `}
              {liveMatch.match.venue}
              {isFinalOver && (
                <span className="px-2 py-0.5 rounded bg-[#ef4444]/15 border border-[#ef4444]/50 text-[#ef4444] text-[10px] font-black">
                  FINAL OVER
                </span>
              )}
            </div>
            <div className="font-display text-2xl text-white">
              {isOnline1v1 && onlineRoom
                ? `${onlineRoom.meta.hostName} vs ${
                    onlineRoom.meta.guestName ?? config.user2.name
                  }`
                : `${liveMatch.match.homeTeam} vs ${liveMatch.match.awayTeam}`}
            </div>
          </div>
          <button
            onClick={() => {
              if (matchId) setPausedMatchId(matchId);
              handleClose();
            }}
            className="p-2 rounded-lg bg-[#070d12] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isOnline1v1 && onlineRoom && !onlineRoom.opponentOnline && (
            <div className="text-xs text-amber-300 border border-amber-400/35 bg-amber-500/[0.06] rounded-md px-3.5 py-2">
              Opponent disconnected · waiting to reconnect...
            </div>
          )}

          {/* Rolling Animated Scoreboard */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`bg-[#070d12] border rounded-lg p-4 transition-snappy ${
                liveMatch.currentInnings === 1 && isFourFlash
                  ? 'border-[#22e56b] bg-[#22e56b]/10'
                  : liveMatch.currentInnings === 1 && isWicketEvent
                  ? 'border-[#ef4444] bg-[#ef4444]/10 animate-wicket-shake'
                  : 'border-white/[0.08]'
              }`}
            >
              <div className="text-xs text-slate-400">
                1st Innings • {liveMatch.innings1.battingTeam}
              </div>
              <div
                key={`i1-${liveMatch.innings1.runs}-${liveMatch.innings1.wickets}`}
                className={`font-display text-4xl text-white tabular-nums mt-0.5 transition-all duration-300 ${
                  liveMatch.currentInnings === 1 && isSixPop ? 'animate-six-pop' : ''
                }`}
              >
                {liveMatch.innings1.runs}/{liveMatch.innings1.wickets}{' '}
                <span className="font-sans text-sm font-normal text-slate-400">
                  ({formatOvers(liveMatch.innings1.legalBalls)} ov)
                </span>
              </div>
            </div>

            <div
              className={`bg-[#070d12] border rounded-lg p-4 transition-snappy ${
                liveMatch.currentInnings === 2 && isFourFlash
                  ? 'border-[#22e56b] bg-[#22e56b]/10'
                  : liveMatch.currentInnings === 2 && isWicketEvent
                  ? 'border-[#ef4444] bg-[#ef4444]/10 animate-wicket-shake'
                  : 'border-white/[0.08]'
              }`}
            >
              <div className="text-xs text-slate-400">
                2nd Innings •{' '}
                {liveMatch.innings2
                  ? `${liveMatch.innings2.battingTeam} (Target ${liveMatch.target})`
                  : 'Yet to bat'}
              </div>
              {liveMatch.innings2 ? (
                <div
                  key={`i2-${liveMatch.innings2.runs}-${liveMatch.innings2.wickets}`}
                  className={`font-display text-4xl text-[#22e56b] tabular-nums mt-0.5 transition-all duration-300 ${
                    liveMatch.currentInnings === 2 && isSixPop ? 'animate-six-pop' : ''
                  }`}
                >
                  {liveMatch.innings2.runs}/{liveMatch.innings2.wickets}{' '}
                  <span className="font-sans text-sm font-normal text-slate-400">
                    ({formatOvers(liveMatch.innings2.legalBalls)} ov)
                  </span>
                </div>
              ) : (
                <div className="text-sm text-slate-500 mt-2">
                  Waiting for 1st innings
                </div>
              )}
            </div>
          </div>

          {/* Fall of Wicket Broadcast Ticker Banner */}
          {isWicketEvent && lastBall && !liveMatch.isComplete && (
            <div className="bg-[#ef4444]/15 border border-[#ef4444]/50 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 animate-fow-slide">
              <div className="text-xs font-extrabold text-rose-200">
                OUT! {fowBatter?.name ?? 'Batter'} — {fowBatter?.runs ?? 0} (
                {fowBatter?.balls ?? 0}) • b {fowBowler?.name ?? 'Bowler'} •{' '}
                <span className="text-white">
                  {lastBall.totalScore}/{lastBall.totalWickets} (
                  {formatOvers(inn.legalBalls)})
                </span>
              </div>
              {newBatter && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-black/40 text-[#22e56b]">
                  Walking in: {newBatter.name} ({newBatter.battingHand})
                </span>
              )}
            </div>
          )}

          {/* Smooth Win Probability Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-sky-400 tabular-nums">
                {liveMatch.match.homeTeam} {homeProb}%
              </span>
              <span className="text-amber-400 tabular-nums">
                {liveMatch.match.awayTeam} {awayProb}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
              <div
                className="h-full transition-snappy"
                style={{
                  width: `${homeProb}%`,
                  backgroundColor: getFranchiseColor(
                    liveMatch.match.homeTeam,
                    customColors
                  ),
                }}
              />
              <div
                className="h-full transition-snappy"
                style={{
                  width: `${awayProb}%`,
                  backgroundColor: getFranchiseColor(
                    liveMatch.match.awayTeam,
                    customColors
                  ),
                }}
              />
            </div>
          </div>

          {/* Live Equation Strip (Final Over 2nd Innings Only) */}
          {isFinalOver && runsNeededFinal !== null && (
            <div className="flex justify-center">
              <div className="px-4 py-1.5 rounded-full bg-[#f59e0b]/15 border border-[#f59e0b]/50 text-amber-300 font-display text-lg tracking-wider tabular-nums">
                NEED {runsNeededFinal} OFF {ballsLeftFinal} BALL{ballsLeftFinal === 1 ? '' : 'S'}
              </div>
            </div>
          )}

          {/* Live Ticker Strip: 6-Ball Current Over Pill Strip + Lower-Third Caption */}
          {!liveMatch.isComplete && (
            <div className="bg-[#070d12] border border-white/[0.08] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  THIS OVER
                </span>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: 6 }, (_, idx) => {
                    const b = currentOverBalls[idx];
                    if (!b) {
                      const isIncoming = isFinalOver && idx === nextBallSlotIdx;
                      return (
                        <span
                          key={idx}
                          className={`w-7 h-7 rounded-full border flex items-center justify-center text-[10px] ${
                            isIncoming
                              ? 'border-[#22e56b] text-[#22e56b] bg-[#22e56b]/10 motion-safe:animate-pulse'
                              : 'border-dashed border-white/15 text-slate-600'
                          }`}
                        >
                          •
                        </span>
                      );
                    }
                    const cls = b.isWicket
                      ? 'bg-[#ef4444] text-white border-[#ef4444] animate-stamp-slap'
                      : b.runs === 6
                      ? 'bg-[#22e56b] text-[#070d12] border-[#22e56b]'
                      : b.runs === 4
                      ? 'bg-sky-400 text-[#070d12] border-sky-400'
                      : b.extras > 0
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-800 text-slate-200 border-white/10';
                    const label = b.isWicket
                      ? 'W'
                      : b.extras > 0
                      ? 'Wd'
                      : String(b.runs);
                    return (
                      <span
                        key={idx}
                        className={`w-7 h-7 rounded-full border font-bold text-[11px] flex items-center justify-center tabular-nums ${cls}`}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs text-slate-300 truncate max-w-md font-medium">
                {lastBall ? lastBall.commentary : 'Broadcast ready...'}
              </div>
            </div>
          )}

          {/* Post-Match Chalkboard Summary */}
          {liveMatch.isComplete && (
            <div className="bg-[#06140d] border border-[#22e56b]/45 rounded-lg p-4 space-y-2.5">
              <div className="text-center font-display text-2xl text-[#22e56b] uppercase tracking-wide">
                {isOnline1v1 && onlineRoom && liveMatch.match.winner
                  ? (() => {
                      const winnerName =
                        liveMatch.match.winner === config.user1.code
                          ? onlineRoom.meta.hostName
                          : onlineRoom.meta.guestName ?? config.user2.name;
                      return (liveMatch.match.marginText ?? '').replace(
                        liveMatch.match.winner,
                        winnerName.toUpperCase()
                      );
                    })()
                  : liveMatch.match.marginText}
              </div>
              {liveMatch.match.whyLines && liveMatch.match.whyLines.length > 0 ? (
                <div className="bg-black/40 border border-white/10 rounded-md p-3 font-mono text-[11px] text-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#22e56b]">
                    LOCKER-ROOM CHALKBOARD • WHY YOU WON / LOST
                  </div>
                  {liveMatch.match.whyLines.map((line, idx) => (
                    <div key={idx} className="leading-relaxed">
                      • {line}
                    </div>
                  ))}
                </div>
              ) : (
                liveMatch.match.whySummary && (
                  <div className="text-center text-xs text-slate-200 font-medium">
                    {liveMatch.match.whySummary}
                  </div>
                )
              )}
              {liveMatch.match.potmPlayerId && (
                <div className="text-center text-xs text-slate-300">
                  Player of the Match:{' '}
                  <span className="font-bold text-amber-300">
                    {liveMatch.playerMap[liveMatch.match.potmPlayerId]?.name}
                  </span>
                </div>
              )}
              {isQuickMatch && (
                <div className="pt-1 flex items-center justify-center gap-2.5">
                  <button
                    onClick={closeQuickMatch}
                    className="px-4 py-1.5 rounded-md bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-bold text-xs cursor-pointer"
                  >
                    Rematch (Adjust Pitch / XI)
                  </button>
                  <button
                    onClick={closeQuickMatch}
                    className="px-4 py-1.5 rounded-md bg-[#070d12] hover:bg-white/[0.08] border border-white/[0.12] text-white font-bold text-xs cursor-pointer"
                  >
                    New Quick Match
                  </button>
                </div>
              )}
              {isOnline1v1 && (
                <div className="pt-2 space-y-2.5">
                  {onlineFaceOff?.rematchInvite && (
                    <div className="bg-[#0d1720] border border-[#22e56b]/50 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-200 font-semibold">
                        {onlineFaceOff.rematchInvite.fromName} wants{' '}
                        {onlineFaceOff.rematchInvite.kind === 'same_squads'
                          ? 'a rematch (same squads)'
                          : 'a new 1v1 draft'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={acceptOnlineRematch}
                          className="px-3 py-1 rounded bg-[#22e56b] text-[#070d12] font-bold text-[11px] cursor-pointer"
                        >
                          ACCEPT
                        </button>
                        <button
                          onClick={declineOnlineRematch}
                          className="px-3 py-1 rounded bg-[#070d12] border border-white/[0.12] text-slate-300 font-bold text-[11px] cursor-pointer"
                        >
                          DECLINE
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      onClick={() => requestOnlineRematch('same_squads')}
                      className="px-4 py-1.5 rounded-md bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-bold text-xs cursor-pointer"
                    >
                      REMATCH
                    </button>
                    <button
                      onClick={() => requestOnlineRematch('new_draft')}
                      className="px-4 py-1.5 rounded-md bg-[#0d1720] hover:bg-white/[0.08] border border-white/[0.12] text-white font-bold text-xs cursor-pointer"
                    >
                      NEW 1V1 DRAFT
                    </button>
                    <button
                      onClick={leaveOnlineRoom}
                      className="px-4 py-1.5 rounded-md bg-[#070d12] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 font-bold text-xs cursor-pointer"
                    >
                      LEAVE ROOM
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clean Broadcast Playback Controls */}
          {!liveMatch.isComplete && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#070d12] border border-white/[0.08] rounded-lg p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() =>
                    setPausedMatchId((prev) =>
                      prev === matchId ? null : matchId
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-bold text-xs cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" /> Play Flow
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1 bg-[#0d1720] p-1 rounded border border-white/[0.08]">
                  <button
                    onClick={() => setSpeed('1x')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      speed === '1x'
                        ? 'bg-[#22e56b] text-[#070d12]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Flow (1x)
                  </button>
                  <button
                    onClick={() => setSpeed('2x')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      speed === '2x'
                        ? 'bg-[#22e56b] text-[#070d12]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Brisk (2x)
                  </button>
                  <button
                    onClick={() => {
                      if (matchId) setPausedMatchId(matchId);
                      finishLiveMatch();
                    }}
                    className="px-2.5 py-1 rounded text-[11px] font-bold text-amber-300 hover:bg-amber-500/15 cursor-pointer flex items-center gap-1"
                  >
                    <FastForward className="w-3 h-3" /> Instant
                  </button>
                </div>

                {inn.legalBalls < 90 && (
                  <button
                    onClick={handleSkipToDeath}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.1] text-[11px] font-bold text-slate-300 cursor-pointer"
                  >
                    <SkipForward className="w-3 h-3 text-[#22e56b]" />
                    Skip to Death (Over 16)
                  </button>
                )}
              </div>

              {controlledTeam && !isOnline1v1 && (
                <div className="flex flex-wrap items-center gap-2">
                  {userTeamsInMatch.length === 2 && (
                    <div className="flex items-center gap-1 bg-[#0d1720] p-1 rounded border border-white/[0.08]">
                      {userTeamsInMatch.map((code) => (
                        <button
                          key={code}
                          onClick={() => setActiveUserTeam(code)}
                          className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            controlledTeam === code
                              ? 'bg-sky-500 text-[#070d12]'
                              : 'text-slate-400'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1 bg-[#0d1720] p-1 rounded border border-white/[0.08]">
                    {(['attacking', 'normal', 'defensive'] as MatchTactic[]).map(
                      (t) => (
                        <button
                          key={t}
                          onClick={() => setLiveTactic(controlledTeam, t)}
                          className={`px-2 py-1 rounded text-[10px] font-bold capitalize cursor-pointer ${
                            liveMatch.tactics[controlledTeam] === t
                              ? 'bg-[#22e56b] text-[#070d12]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {t}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    onClick={() => {
                      if (matchId) setPausedMatchId(matchId);
                      setSubError(null);
                      setShowImpactModal(true);
                    }}
                    disabled={inn.legalBalls > 84}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-purple-500/20 border border-purple-400/50 hover:bg-purple-500/30 disabled:opacity-40 text-purple-200 font-bold text-xs cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 stroke-[1.5]" />
                    {inn.legalBalls > 84
                      ? 'Impact window closed (14.0)'
                      : `Impact Sub (${controlledTeam})`}
                  </button>
                </div>
              )}
            </div>
          )}

          {showImpactModal && controlledTeam && controlledRoster && (
            <div className="bg-[#070d12] border border-purple-500/40 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-purple-300">
                  Trigger Impact Sub for {controlledTeam} (Paused • Active through Over 14.0)
                </h3>
                <button
                  onClick={() => setShowImpactModal(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              {userOverseasInXI >= 4 && (
                <div className="flex items-center gap-2 p-2.5 rounded bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  XI has 4 Overseas players — Impact Sub MUST be Indian unless replacing an Overseas player.
                </div>
              )}
              {subError && (
                <div className="text-xs text-rose-400 font-semibold">{subError}</div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <select
                  value={selectedIn}
                  onChange={(e) => setSelectedIn(e.target.value)}
                  className="bg-[#0d1720] border border-white/[0.1] rounded p-2 text-white"
                >
                  <option value="">Incoming Impact Sub...</option>
                  {controlledRoster.impactSubs.map((id) => {
                    const p = liveMatch.playerMap[id];
                    return (
                      <option key={id} value={id}>
                        {p?.name} ({p?.role}, {p?.isOverseas ? 'OS' : 'IND'})
                      </option>
                    );
                  })}
                </select>
                <select
                  value={selectedOut}
                  onChange={(e) => setSelectedOut(e.target.value)}
                  className="bg-[#0d1720] border border-white/[0.1] rounded p-2 text-white"
                >
                  <option value="">Outgoing XI Player...</option>
                  {controlledRoster.startingXI.map((id) => {
                    const p = liveMatch.playerMap[id];
                    return (
                      <option key={id} value={id}>
                        {p?.name} ({p?.role}, {p?.isOverseas ? 'OS' : 'IND'})
                      </option>
                    );
                  })}
                </select>
              </div>
              <button
                onClick={handleConfirmSub}
                disabled={
                  !selectedIn ||
                  !selectedOut ||
                  !canUseImpactSub(
                    liveMatch,
                    controlledTeam,
                    selectedIn,
                    selectedOut
                  ).ok
                }
                className="px-4 py-2 rounded bg-[#22e56b] disabled:opacity-40 text-[#070d12] font-bold text-xs cursor-pointer"
              >
                Confirm Substitution
              </button>
            </div>
          )}

          {/* Two-Innings Scorecard + Crease Matchups + Worm & Manhattan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 space-y-3">
              {[liveMatch.innings1, liveMatch.innings2].map(
                (innState, idx) =>
                  innState && (
                    <div
                      key={idx}
                      className="bg-[#070d12] border border-white/[0.08] rounded-lg p-3 space-y-2 text-xs"
                    >
                      <div className="font-bold text-[#22e56b] uppercase text-[11px]">
                        {innState.battingTeam} Batting ({innState.runs}/
                        {innState.wickets})
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          {topBatters(innState).map((b) => (
                            <div
                              key={b.playerId}
                              className="flex justify-between text-[11px]"
                            >
                              <span className="truncate text-slate-200">
                                {b.name}
                              </span>
                              <span className="tabular-nums font-bold text-white">
                                {b.runs}({b.balls})
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1 border-l border-white/[0.08] pl-3">
                          {topBowlers(innState).map((bw) => (
                            <div
                              key={bw.playerId}
                              className="flex justify-between text-[11px]"
                            >
                              <span className="truncate text-slate-300">
                                {bw.name}
                              </span>
                              <span className="tabular-nums font-bold text-amber-400">
                                {bw.wickets}-{bw.runsConceded}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )
              )}
            </div>

            <div className="lg:col-span-6 space-y-3">
              {!liveMatch.isComplete &&
                (inn.strikerId || inn.currentBowlerId) && (
                  <div className="bg-[#070d12] border border-white/[0.08] rounded-md p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {inn.strikerId && liveMatch.playerMap[inn.strikerId] && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#22e56b] font-bold">
                          * {liveMatch.playerMap[inn.strikerId].name}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase">
                          | {liveMatch.playerMap[inn.strikerId].battingHand}
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          {inn.batters[inn.strikerId]?.runs ?? 0}(
                          {inn.batters[inn.strikerId]?.balls ?? 0})
                        </span>
                      </div>
                    )}
                    {inn.currentBowlerId &&
                      liveMatch.playerMap[inn.currentBowlerId] && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-amber-300 font-bold">
                            {liveMatch.playerMap[inn.currentBowlerId].name}
                          </span>
                          <span className="text-[9px] text-amber-400/80 font-bold uppercase">
                            |{' '}
                            {liveMatch.playerMap[
                              inn.currentBowlerId
                            ].bowlingStyle.includes('Off-break')
                              ? 'OFF'
                              : liveMatch.playerMap[
                                  inn.currentBowlerId
                                ].bowlingStyle.includes('Leg-break')
                              ? 'LEG'
                              : liveMatch.playerMap[
                                  inn.currentBowlerId
                                ].bowlingStyle.includes('Slow left-arm')
                              ? 'LAO'
                              : 'PACE'}
                          </span>
                        </div>
                      )}
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#070d12] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Runs Worm
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={wormData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis dataKey="over" stroke="#64748B" fontSize={10} />
                        <YAxis stroke="#64748B" fontSize={10} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0d1720',
                            borderColor: '#334155',
                            fontSize: '11px',
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey={liveMatch.innings1.battingTeam}
                          stroke="#22e56b"
                          strokeWidth={2}
                          dot={false}
                        />
                        {liveMatch.innings2 && (
                          <Line
                            type="monotone"
                            dataKey={liveMatch.innings2.battingTeam}
                            stroke="#F59E0B"
                            strokeWidth={2}
                            dot={false}
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-[#070d12] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
                    <span>Manhattan</span>
                    <span className="text-[9px] text-rose-400">● = Wicket</span>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={manhattanData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis dataKey="over" stroke="#64748B" fontSize={10} />
                        <YAxis stroke="#64748B" fontSize={10} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0d1720',
                            borderColor: '#334155',
                            fontSize: '11px',
                          }}
                        />
                        <Bar
                          dataKey="runs"
                          fill="#22e56b"
                          radius={[3, 3, 0, 0]}
                          label={(props: {
                            x?: unknown;
                            y?: unknown;
                            width?: unknown;
                            index?: number;
                          }) => {
                            const idx = props.index ?? 0;
                            const w = manhattanData[idx]?.wickets ?? 0;
                            if (w <= 0) return <g key={idx} />;
                            const cx =
                              Number(props.x ?? 0) +
                              Number(props.width ?? 0) / 2;
                            const cy = Math.max(
                              6,
                              Number(props.y ?? 10) - 5
                            );
                            return (
                              <circle
                                key={idx}
                                cx={cx}
                                cy={cy}
                                r={3.5}
                                fill="#ef4444"
                              />
                            );
                          }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

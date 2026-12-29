'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  FastForward,
  Flame,
  Play,
  Sliders,
  Trophy,
  Tv,
} from 'lucide-react';
import { getFranchiseColor } from '@/data/franchises';
import { computeStandings } from '@/lib/engine/standings';
import { useGameStore } from '@/store/useGameStore';
import LiveMatchModal from './LiveMatchModal';

export default function SeasonSimulator() {
  const {
    phase,
    config,
    schedule,
    accumulators,
    getTeamMap,
    selectMatchForPrep,
    openLiveMatch,
    simNextMatchday,
    simToPlayoffs,
    simNextPlayoffMatch,
  } = useGameStore();

  const [rightTab, setRightTab] = useState<'matches' | 'caps'>('matches');

  const teamMap = useMemo(() => getTeamMap(), [getTeamMap]);
  const customColors = useMemo(
    () => ({
      [config.user1.code]: config.user1.primaryColor,
      [config.user2.code]: config.user2.primaryColor,
    }),
    [config.user1, config.user2]
  );

  const standings = useMemo(
    () => computeStandings(schedule, teamMap),
    [schedule, teamMap]
  );
  const leagueMatches = schedule.filter((m) => m.stage === 'league');
  const playoffMatches = schedule.filter((m) => m.stage !== 'league');
  const completedLeague = leagueMatches.filter(
    (m) => m.status === 'completed'
  ).length;
  const leagueDone = completedLeague === 66;

  const userCodes = new Set([config.user1.code, config.user2.code]);
  const nextUserMatch = schedule.find(
    (m) =>
      m.status === 'scheduled' &&
      (userCodes.has(m.homeTeam) || userCodes.has(m.awayTeam))
  );

  const accList = useMemo(() => Object.values(accumulators), [accumulators]);
  const orangeCap = useMemo(
    () => [...accList].sort((a, b) => b.runs - a.runs).slice(0, 8),
    [accList]
  );
  const purpleCap = useMemo(
    () => [...accList].sort((a, b) => b.wickets - a.wickets).slice(0, 8),
    [accList]
  );
  const mvpList = useMemo(
    () => [...accList].sort((a, b) => b.mvpPoints - a.mvpPoints).slice(0, 8),
    [accList]
  );

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#070d12] text-slate-100 px-4 py-6">
      <LiveMatchModal />

      <div className="max-w-[1440px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#22e56b]">
              12-TEAM LEAGUE • {completedLeague}/66 MATCHES • SEED #{config.seed}
            </div>
            <h1 className="font-display text-4xl text-white mt-0.5">
              {phase === 'table'
                ? '12-TEAM POINTS TABLE'
                : phase === 'playoffs'
                ? 'PAGE-PLAYOFF BRACKET'
                : 'IPL SEASON CENTRE'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {config.resultMode === 'match_by_match' && nextUserMatch && (
              <button
                onClick={() => selectMatchForPrep(nextUserMatch.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d1720] hover:bg-white/[0.06] border border-[#22e56b]/50 text-[#22e56b] font-bold text-xs cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                Prep Next Match ({nextUserMatch.homeTeam} vs{' '}
                {nextUserMatch.awayTeam})
              </button>
            )}

            {!leagueDone ? (
              <>
                <button
                  onClick={simNextMatchday}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-bold text-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Sim Next Matchday (6)
                </button>
                <button
                  onClick={simToPlayoffs}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#070d12] font-bold text-xs cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Sim to Playoffs
                </button>
              </>
            ) : (
              <button
                onClick={simNextPlayoffMatch}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#22e56b] hover:bg-[#1fd160] text-[#070d12] font-display text-lg tracking-wider cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                SIM NEXT PLAYOFF
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: 12-Team Points Table + Page-Playoff Bracket */}
          <section className="lg:col-span-7 bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-white">
                COMBINED 12-TEAM STANDINGS
              </h2>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Top 4 Qualify • All-out = 20.0 NRR
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 uppercase text-[10px]">
                    <th className="py-2 px-2">#</th>
                    <th className="py-2 px-2">Team</th>
                    <th className="py-2 px-2 text-center">Grp</th>
                    <th className="py-2 px-2 text-center">P</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center">L</th>
                    <th className="py-2 px-2 text-right">NRR</th>
                    <th className="py-2 px-2 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((row, idx) => {
                    const isUser = userCodes.has(row.franchiseCode);
                    return (
                      <tr
                        key={row.franchiseCode}
                        className={`border-b border-white/[0.05] ${
                          idx === 3 ? 'border-b-2 border-b-[#22e56b]/50' : ''
                        } ${isUser ? 'bg-[#22e56b]/10' : ''}`}
                      >
                        <td className="py-2 px-2 font-bold text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-1.5 h-5 rounded flex items-center justify-center text-[10px] font-black"
                              style={{
                                backgroundColor: getFranchiseColor(
                                  row.franchiseCode,
                                  customColors
                                ),
                                color:
                                  row.franchiseCode === 'CSK'
                                    ? '#0F172A'
                                    : '#070d12',
                              }}
                            >
                              {row.franchiseCode}
                            </span>
                            <span className="font-bold text-white">
                              {row.franchiseCode}
                            </span>
                            {isUser && (
                              <span className="text-[9px] px-1 py-0.5 rounded bg-white/10 text-slate-200 font-bold">
                                {row.franchiseCode === config.user1.code
                                  ? 'P1'
                                  : 'P2'}
                              </span>
                            )}
                            {row.badge === 'Q' && (
                              <span className="px-1.5 py-0.5 rounded bg-[#22e56b]/20 text-[#22e56b] text-[10px] font-black">
                                Q
                              </span>
                            )}
                            {row.badge === 'E' && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-black">
                                E
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center text-slate-400">
                          {row.group}
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums">
                          {row.played}
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums text-[#22e56b] font-bold">
                          {row.won}
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums text-rose-300">
                          {row.lost}
                        </td>
                        <td
                          className={`py-2 px-2 text-right tabular-nums font-mono ${
                            row.nrr >= 0 ? 'text-[#22e56b]' : 'text-rose-300'
                          }`}
                        >
                          {row.nrr >= 0
                            ? `+${row.nrr.toFixed(3)}`
                            : row.nrr.toFixed(3)}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-white tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {playoffMatches.length > 0 && (
              <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                <div className="font-display text-lg text-[#22e56b]">
                  PAGE-PLAYOFF BRACKET
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {playoffMatches.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg bg-[#070d12] border border-[#22e56b]/30 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#22e56b]">
                          {m.stage}
                        </div>
                        <div className="font-bold text-white">
                          {m.homeTeam} vs {m.awayTeam}
                        </div>
                        {m.status === 'completed' && (
                          <div className="text-[11px] text-emerald-300 mt-0.5">
                            {m.marginText}
                          </div>
                        )}
                      </div>
                      {m.status === 'scheduled' && (
                        <button
                          onClick={() => openLiveMatch(m.id)}
                          className="px-2.5 py-1.5 rounded bg-[#22e56b] text-[#070d12] font-bold text-[11px] cursor-pointer"
                        >
                          Watch Live
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right: Fixtures & Caps */}
          <section className="lg:col-span-5 bg-[#0d1720] border border-white/[0.08] rounded-xl p-4 space-y-4">
            <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3">
              <button
                onClick={() => setRightTab('matches')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  rightTab === 'matches'
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'bg-[#070d12] text-slate-300 border border-white/[0.08]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" /> Fixtures (
                {leagueMatches.length})
              </button>
              <button
                onClick={() => setRightTab('caps')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  rightTab === 'caps'
                    ? 'bg-[#22e56b] text-[#070d12]'
                    : 'bg-[#070d12] text-slate-300 border border-white/[0.08]'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> Orange / Purple / MVP
              </button>
            </div>

            {rightTab === 'matches' ? (
              <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1">
                {leagueMatches.map((m) => {
                  const isDerby =
                    userCodes.has(m.homeTeam) && userCodes.has(m.awayTeam);
                  const isUser =
                    userCodes.has(m.homeTeam) || userCodes.has(m.awayTeam);
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                        isDerby
                          ? 'bg-amber-500/15 border-amber-400/50'
                          : isUser
                          ? 'bg-[#22e56b]/10 border-[#22e56b]/35'
                          : 'bg-[#070d12] border-white/[0.08]'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] text-slate-400">
                          #{m.matchNumber} • {m.venue}
                          {isDerby ? ' • USER DERBY' : ''}
                        </div>
                        <div className="font-bold text-white mt-0.5">
                          {m.homeTeam} vs {m.awayTeam}
                        </div>
                        {m.status === 'completed' && (
                          <div className="text-[11px] text-[#22e56b] mt-0.5">
                            {m.marginText}
                          </div>
                        )}
                      </div>
                      {m.status === 'scheduled' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isUser && config.resultMode === 'match_by_match' && (
                            <button
                              onClick={() => selectMatchForPrep(m.id)}
                              className="px-2 py-1.5 rounded bg-[#0d1720] border border-white/[0.1] text-slate-200 text-[10px] font-bold cursor-pointer"
                            >
                              Prep
                            </button>
                          )}
                          <button
                            onClick={() => openLiveMatch(m.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0d1720] hover:bg-[#22e56b] hover:text-[#070d12] border border-white/[0.1] text-[#22e56b] font-bold text-[11px] transition cursor-pointer"
                          >
                            <Tv className="w-3 h-3" /> Live
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
                {[
                  {
                    title: 'Orange Cap (Runs)',
                    color: 'text-orange-400',
                    list: orangeCap,
                    val: (p: (typeof orangeCap)[0]) => `${p.runs}`,
                  },
                  {
                    title: 'Purple Cap (Wickets)',
                    color: 'text-purple-400',
                    list: purpleCap,
                    val: (p: (typeof purpleCap)[0]) => `${p.wickets}`,
                  },
                  {
                    title: 'MVP Leaderboard',
                    color: 'text-[#22e56b]',
                    list: mvpList,
                    val: (p: (typeof mvpList)[0]) =>
                      `${Math.round(p.mvpPoints)} pts`,
                  },
                ].map((grp) => (
                  <div key={grp.title} className="space-y-1.5">
                    <div
                      className={`text-xs font-bold uppercase flex items-center gap-1.5 ${grp.color}`}
                    >
                      <Award className="w-3.5 h-3.5" /> {grp.title}
                    </div>
                    {grp.list.map((p, i) => (
                      <div
                        key={p.playerId}
                        className="flex justify-between text-xs px-2.5 py-1.5 rounded bg-[#070d12] border border-white/[0.08]"
                      >
                        <span>
                          {i + 1}. {p.name}{' '}
                          <span className="text-slate-400">
                            ({p.franchiseCode})
                          </span>
                        </span>
                        <span className={`font-bold tabular-nums ${grp.color}`}>
                          {grp.val(p)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

import {
  buildDetailedWhyLines,
  computeBatterMomentum,
  computeCrunchPressure,
  computeMatchupEdge,
  computeOrderWeightedBatting,
  computeOversWeightedBowling,
  createSeededRng,
  getConditionsMultipliers,
  getTacticModifiers,
  getVenueFingerprint,
  isSpinnerStyle,
  resolvePlayerPhaseSplits,
} from '@/lib/engine/simulate';
import { FRANCHISE_MAP } from '@/data/franchises';
import { PlayerSeason } from '@/types/player';
import {
  BallEvent,
  BatterInnings,
  BowlerSpell,
  InningsState,
  MatchTactic,
  PlayerSeasonAccumulator,
  ScheduledMatch,
  SuperOverResult,
  TeamCode,
  TeamRoster,
} from '@/types/tournament';

export interface LiveMatchState {
  match: ScheduledMatch;
  currentInnings: 1 | 2;
  innings1: InningsState;
  innings2: InningsState | null;
  target: number | null;
  tactics: Record<TeamCode, MatchTactic>;
  playerMap: Record<string, PlayerSeason>;
  rosters: Record<TeamCode, TeamRoster>;
  ballLog: BallEvent[];
  winProbHome: number; // 0..100
  formModifiers: Record<string, number>; // playerId -> -4..+5
  fatiguePenalties: Record<string, number>; // playerId -> 0..6
  useSeasonForm: boolean;
  rng: () => number;
  isComplete: boolean;
}

function getFormModifier(
  acc?: PlayerSeasonAccumulator,
  useSeasonForm = true
): number {
  if (!useSeasonForm || !acc || acc.recentPerformances.length === 0) return 0;
  // Lightweight EMA across recent performances (-4 to +5)
  let ema = acc.recentPerformances[0];
  for (let i = 1; i < acc.recentPerformances.length; i++) {
    ema = acc.recentPerformances[i] * 0.55 + ema * 0.45;
  }
  return Math.max(-4, Math.min(5, Math.round(ema)));
}

function initInnings(
  battingTeam: TeamCode,
  bowlingTeam: TeamCode,
  rosters: Record<TeamCode, TeamRoster>,
  playerMap: Record<string, PlayerSeason>
): InningsState {
  const batRoster = rosters[battingTeam];
  const bowlRoster = rosters[bowlingTeam];

  const batters: Record<string, BatterInnings> = {};
  for (const pid of batRoster.startingXI) {
    const p = playerMap[pid];
    if (!p) continue;
    batters[pid] = {
      playerId: pid,
      playerKey: p.playerKey,
      name: p.name,
      isOverseas: p.isOverseas,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissalText: 'not out',
      didBat: false,
    };
  }

  const bowlers: Record<string, BowlerSpell> = {};
  for (const pid of bowlRoster.startingXI) {
    const p = playerMap[pid];
    if (!p) continue;
    bowlers[pid] = {
      playerId: pid,
      playerKey: p.playerKey,
      name: p.name,
      isOverseas: p.isOverseas,
      overs: 0,
      balls: 0,
      fairDeliveries: 0,
      runsConceded: 0,
      wickets: 0,
      dots: 0,
      maidens: 0,
    };
  }

  const strikerId = batRoster.startingXI[0] ?? null;
  const nonStrikerId = batRoster.startingXI[1] ?? null;
  if (strikerId && batters[strikerId]) batters[strikerId].didBat = true;
  if (nonStrikerId && batters[nonStrikerId]) batters[nonStrikerId].didBat = true;

  const firstBowler = pickNextBowler(
    bowlRoster.startingXI,
    bowlers,
    playerMap,
    null,
    0
  );

  return {
    battingTeam,
    bowlingTeam,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    allOut: false,
    battingOrder: [...batRoster.startingXI],
    batters,
    bowlers,
    strikerId,
    nonStrikerId,
    currentBowlerId: firstBowler,
    lastBowlerId: null,
    overByOverRuns: [],
    partnershipRuns: 0,
    impactSub: {
      used: false,
      team: battingTeam,
      inPlayerId: null,
      outPlayerId: null,
      overUsed: null,
      inningsNumber: null,
    },
  };
}

function pickNextBowler(
  activeXI: string[],
  bowlers: Record<string, BowlerSpell>,
  playerMap: Record<string, PlayerSeason>,
  lastBowlerId: string | null,
  overIndex: number
): string | null {
  const candidates = activeXI.filter((id) => {
    const spell = bowlers[id];
    if (!spell) return false;
    if (id === lastBowlerId) return false;
    if (spell.fairDeliveries >= 24) return false; // 4-over max quota
    return true;
  });

  if (candidates.length === 0) return null;

  const phaseKey: 'ppBowl' | 'midBowl' | 'deathBowl' =
    overIndex < 6 ? 'ppBowl' : overIndex < 15 ? 'midBowl' : 'deathBowl';

  candidates.sort((a, b) => {
    const pa = playerMap[a];
    const pb = playerMap[b];
    const ra = pa
      ? resolvePlayerPhaseSplits(pa)[phaseKey] +
        (pa.role === 'BOWL' ? 12 : pa.role === 'AR' ? 6 : -15)
      : 40;
    const rb = pb
      ? resolvePlayerPhaseSplits(pb)[phaseKey] +
        (pb.role === 'BOWL' ? 12 : pb.role === 'AR' ? 6 : -15)
      : 40;
    return rb - ra;
  });

  return candidates[0];
}

export function createLiveMatchState(
  match: ScheduledMatch,
  rosters: Record<TeamCode, TeamRoster>,
  playerMap: Record<string, PlayerSeason>,
  accumulators: Record<string, PlayerSeasonAccumulator> = {},
  tactics?: Record<TeamCode, MatchTactic>,
  seed?: number,
  forceBatFirst?: TeamCode,
  useSeasonForm = true
): LiveMatchState {
  const rng =
    seed !== undefined
      ? createSeededRng(seed + match.matchNumber * 997)
      : Math.random;

  // Coin toss (50/50; dew venues slightly favor chasing) unless forced
  const homeInfo = FRANCHISE_MAP[match.homeTeam as keyof typeof FRANCHISE_MAP];
  const dewFactor = homeInfo?.dewFactor ?? 0.55;
  const batFirst = forceBatFirst
    ? forceBatFirst
    : rng() < (dewFactor > 0.6 ? 0.35 : 0.5)
    ? match.homeTeam
    : match.awayTeam;
  const bowlFirst = batFirst === match.homeTeam ? match.awayTeam : match.homeTeam;

  const formModifiers: Record<string, number> = {};
  const fatiguePenalties: Record<string, number> = {};
  for (const [pid, acc] of Object.entries(accumulators)) {
    formModifiers[pid] = getFormModifier(acc, useSeasonForm);
    fatiguePenalties[pid] = Math.min(6, acc.consecutiveFastOvers);
  }

  return {
    match: { ...match, status: 'live' },
    currentInnings: 1,
    innings1: initInnings(batFirst, bowlFirst, rosters, playerMap),
    innings2: null,
    target: null,
    tactics: tactics ?? {
      [match.homeTeam]: 'normal',
      [match.awayTeam]: 'normal',
    },
    playerMap,
    rosters,
    ballLog: [],
    winProbHome: 50,
    formModifiers,
    fatiguePenalties,
    useSeasonForm,
    rng,
    isComplete: false,
  };
}

/**
 * Checks if an Impact Sub is legal for a team right now.
 * - Max 1 sub per team per match.
 * - Deadline: end of over 14.0 (legalBalls <= 84).
 * - Overseas Trap: if active XI already has 4 overseas players, incoming player MUST be Indian.
 */
export function canUseImpactSub(
  state: LiveMatchState,
  team: TeamCode,
  inPlayerId: string,
  outPlayerId: string
): { ok: boolean; reason?: string } {
  if (state.isComplete) return { ok: false, reason: 'Match is already complete.' };

  const inn = state.currentInnings === 1 ? state.innings1 : state.innings2;
  if (!inn) return { ok: false, reason: 'No active innings.' };

  // Check if team already used an Impact Sub in either innings
  const usedIn1 = state.innings1.impactSub.used && state.innings1.impactSub.team === team;
  const usedIn2 =
    state.innings2?.impactSub.used && state.innings2.impactSub.team === team;
  if (usedIn1 || usedIn2) {
    return { ok: false, reason: 'Impact Player already used by this team.' };
  }

  // Deadline: end of over 14.0 (84 legal balls)
  if (inn.legalBalls > 84) {
    return { ok: false, reason: 'Impact Player deadline (14.0 overs) has passed.' };
  }

  const inPlayer = state.playerMap[inPlayerId];
  const outPlayer = state.playerMap[outPlayerId];
  if (!inPlayer || !outPlayer) {
    return { ok: false, reason: 'Invalid player selection.' };
  }

  // Count overseas in current active XI (excluding outPlayer)
  const roster = state.rosters[team];
  const activeXIIds =
    inn.battingTeam === team
      ? inn.battingOrder
      : Object.keys(inn.bowlers);

  const overseasExcludingOut = activeXIIds
    .filter((id) => id !== outPlayerId)
    .filter((id) => state.playerMap[id]?.isOverseas).length;

  if (inPlayer.isOverseas && overseasExcludingOut >= 4) {
    return {
      ok: false,
      reason: 'Overseas Trap: Active XI already has 4 Overseas players; Impact Sub MUST be Indian.',
    };
  }

  // Cannot sub out someone who hasn't been in XI or already replaced
  if (!roster.startingXI.includes(outPlayerId)) {
    return { ok: false, reason: 'Outgoing player is not in Starting XI.' };
  }

  return { ok: true };
}

/**
 * Applies an Impact Player substitution on the live match state.
 * - Incoming batter can bat (up to 11 batters max per innings).
 * - Incoming bowler gets a fresh 4-over maximum quota regardless of outgoing player's overs.
 * - Outgoing player takes no further part in the match.
 */
export function triggerImpactSub(
  state: LiveMatchState,
  team: TeamCode,
  inPlayerId: string,
  outPlayerId: string
): { ok: boolean; reason?: string; state: LiveMatchState } {
  const check = canUseImpactSub(state, team, inPlayerId, outPlayerId);
  if (!check.ok) return { ok: false, reason: check.reason, state };

  const inn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const inPlayer = state.playerMap[inPlayerId];

  if (inn.battingTeam === team) {
    // Batting team sub: replace an unbatted player in battingOrder (or add if <11 batted)
    const idx = inn.battingOrder.indexOf(outPlayerId);
    if (idx >= 0 && !inn.batters[outPlayerId]?.didBat) {
      inn.battingOrder[idx] = inPlayerId;
    } else if (inn.battingOrder.length < 11) {
      inn.battingOrder.push(inPlayerId);
    } else {
      // Replace last unbatted slot so max 11 batters bat
      const unbattedIdx = inn.battingOrder.findIndex(
        (id) => !inn.batters[id]?.didBat
      );
      if (unbattedIdx >= 0) {
        inn.battingOrder[unbattedIdx] = inPlayerId;
      }
    }
    inn.batters[inPlayerId] = {
      playerId: inPlayerId,
      playerKey: inPlayer.playerKey,
      name: inPlayer.name,
      isOverseas: inPlayer.isOverseas,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissalText: 'not out',
      didBat: false,
    };
  } else {
    // Bowling team sub: incoming bowler gets a FRESH 4-over quota (0 fairDeliveries)
    delete inn.bowlers[outPlayerId];
    inn.bowlers[inPlayerId] = {
      playerId: inPlayerId,
      playerKey: inPlayer.playerKey,
      name: inPlayer.name,
      isOverseas: inPlayer.isOverseas,
      overs: 0,
      balls: 0,
      fairDeliveries: 0,
      runsConceded: 0,
      wickets: 0,
      dots: 0,
      maidens: 0,
    };
    if (inn.currentBowlerId === outPlayerId) {
      inn.currentBowlerId = inPlayerId;
    }
  }

  inn.impactSub = {
    used: true,
    team,
    inPlayerId,
    outPlayerId,
    overUsed: Number((inn.legalBalls / 6).toFixed(1)),
    inningsNumber: state.currentInnings,
  };

  return { ok: true, state };
}

/**
 * Smart AI Impact Sub Logic (enforces <= 14.0 overs deadline and max 4 Overseas):
 * 1) AI Batting 1st & >=4 wickets down inside Over 12.0: sub in batter/AR for pure bowler.
 * 2) AI Batting 2nd & chasing steep target (RRR > 10.5 between Overs 8.0-14.0): sub in finisher/hitter.
 * 3) AI Bowling & defending tight score or flat deck with 10+ overs left (<=10.0 overs): sub in death/spin bowler.
 */
export function evaluateSmartAIImpactSub(state: LiveMatchState): void {
  if (state.isComplete) return;
  const inn = state.currentInnings === 1 ? state.innings1 : state.innings2;
  if (!inn || inn.legalBalls > 84) return; // Deadline: Over 14.0

  const batTeam = inn.battingTeam;
  const bowlTeam = inn.bowlingTeam;
  const batRoster = state.rosters[batTeam];
  const bowlRoster = state.rosters[bowlTeam];

  // Check AI batting team
  if (!batRoster.isUser && batRoster.impactSubs.length > 0) {
    const isCollapse =
      state.currentInnings === 1 && inn.wickets >= 4 && inn.legalBalls <= 72;
    const oversLeft = Math.max(0.5, (120 - inn.legalBalls) / 6);
    const rrr =
      state.currentInnings === 2 && state.target !== null
        ? (state.target - inn.runs) / oversLeft
        : 0;
    const isSteepChase =
      state.currentInnings === 2 &&
      rrr > 10.5 &&
      inn.legalBalls >= 48 &&
      inn.legalBalls <= 84;

    if (isCollapse || isSteepChase) {
      const inCandidates = batRoster.impactSubs
        .map((id) => state.playerMap[id])
        .filter((p): p is PlayerSeason => Boolean(p && (p.role === 'BAT' || p.role === 'AR' || p.role === 'WK')))
        .sort((a, b) => b.ratings.batting - a.ratings.batting);

      const outCandidates = inn.battingOrder
        .filter((id) => !inn.batters[id]?.didBat)
        .map((id) => state.playerMap[id])
        .filter((p): p is PlayerSeason => Boolean(p && p.role === 'BOWL'));

      for (const inP of inCandidates) {
        for (const outP of outCandidates) {
          if (canUseImpactSub(state, batTeam, inP.id, outP.id).ok) {
            const res = triggerImpactSub(state, batTeam, inP.id, outP.id);
            if (res.ok) {
              const reason = isCollapse
                ? `stabilize after early wickets`
                : `chase steep RRR (${rrr.toFixed(1)})`;
              state.ballLog.push({
                innings: state.currentInnings,
                over: Math.floor(inn.legalBalls / 6),
                ball: (inn.legalBalls % 6) + 1,
                strikerId: inn.strikerId ?? '',
                nonStrikerId: inn.nonStrikerId ?? '',
                bowlerId: inn.currentBowlerId ?? '',
                runs: 0,
                extras: 0,
                isWicket: false,
                commentary: `AI Tactical Sub (${batTeam}): brought in ${inP.name} for ${outP.name} to ${reason}.`,
                totalScore: inn.runs,
                totalWickets: inn.wickets,
              });
              return;
            }
          }
        }
      }
    }
  }

  // Check AI bowling team (10+ overs left -> legalBalls <= 60)
  if (!bowlRoster.isUser && bowlRoster.impactSubs.length > 0 && inn.legalBalls <= 60) {
    const isFlatOrTight =
      state.match.conditions?.pitch === 'Flat deck' ||
      (state.currentInnings === 2 && state.target !== null && state.target <= 170);

    if (isFlatOrTight && inn.legalBalls >= 24) {
      const preferSpin = state.match.conditions?.pitch === 'Dry turner';
      const inCandidates = bowlRoster.impactSubs
        .map((id) => state.playerMap[id])
        .filter((p): p is PlayerSeason => Boolean(p && (p.role === 'BOWL' || p.role === 'AR')))
        .sort((a, b) => {
          const aSpin = isSpinnerStyle(a.bowlingStyle) ? 1 : 0;
          const bSpin = isSpinnerStyle(b.bowlingStyle) ? 1 : 0;
          if (preferSpin && aSpin !== bSpin) return bSpin - aSpin;
          return b.ratings.bowling - a.ratings.bowling;
        });

      const outCandidates = Object.keys(inn.bowlers)
        .map((id) => state.playerMap[id])
        .filter(
          (p): p is PlayerSeason =>
            Boolean(p && (p.role === 'BAT' || p.role === 'WK') && (inn.bowlers[p.id]?.fairDeliveries ?? 0) === 0)
        );

      for (const inP of inCandidates) {
        for (const outP of outCandidates) {
          if (canUseImpactSub(state, bowlTeam, inP.id, outP.id).ok) {
            const res = triggerImpactSub(state, bowlTeam, inP.id, outP.id);
            if (res.ok) {
              state.ballLog.push({
                innings: state.currentInnings,
                over: Math.floor(inn.legalBalls / 6),
                ball: (inn.legalBalls % 6) + 1,
                strikerId: inn.strikerId ?? '',
                nonStrikerId: inn.nonStrikerId ?? '',
                bowlerId: inn.currentBowlerId ?? '',
                runs: 0,
                extras: 0,
                isWicket: false,
                commentary: `AI Tactical Sub (${bowlTeam}): brought in ${inP.name} for ${outP.name} for fresh 4-over bowling depth.`,
                totalScore: inn.runs,
                totalWickets: inn.wickets,
              });
              return;
            }
          }
        }
      }
    }
  }
}

function computeWinProbability(state: LiveMatchState): number {
  const home = state.match.homeTeam;
  if (state.currentInnings === 1) {
    const inn = state.innings1;
    const projected =
      inn.legalBalls > 0 ? (inn.runs / inn.legalBalls) * 120 - inn.wickets * 4 : 168;
    const homeBatting = inn.battingTeam === home;
    const diff = (projected - 168) * 0.65;
    const prob = homeBatting ? 50 + diff : 50 - diff;
    return Math.max(5, Math.min(95, Math.round(prob)));
  }

  const inn2 = state.innings2!;
  const target = state.target!;
  const runsNeeded = target - inn2.runs;
  const ballsLeft = 120 - inn2.legalBalls;
  const wicketsLeft = 10 - inn2.wickets;

  if (runsNeeded <= 0) {
    return inn2.battingTeam === home ? 100 : 0;
  }
  if (ballsLeft <= 0 || wicketsLeft <= 0) {
    return inn2.battingTeam === home ? 0 : 100;
  }

  const reqRR = (runsNeeded / ballsLeft) * 6;
  const chaseScore = 50 + (9.0 - reqRR) * 7 + (wicketsLeft - 5) * 3.5;
  const clamped = Math.max(3, Math.min(97, Math.round(chaseScore)));
  return inn2.battingTeam === home ? clamped : 100 - clamped;
}

function playSuperOver(
  battingFirst: TeamCode,
  battingSecond: TeamCode,
  rosters: Record<TeamCode, TeamRoster>,
  playerMap: Record<string, PlayerSeason>,
  rng: () => number
): SuperOverResult[] {
  const results: SuperOverResult[] = [];
  let round = 1;

  while (round <= 5) {
    const simSO = (batTeam: TeamCode, bowlTeam: TeamCode) => {
      const batXI = rosters[batTeam].startingXI
        .map((id) => playerMap[id])
        .filter(Boolean)
        .sort((a, b) => b.phase.batting.death - a.phase.batting.death);
      const bowlXI = rosters[bowlTeam].startingXI
        .map((id) => playerMap[id])
        .filter(Boolean)
        .sort((a, b) => b.phase.bowling.death - a.phase.bowling.death);

      const batRating = batXI[0]?.phase.batting.death ?? 75;
      const bowlRating = bowlXI[0]?.phase.bowling.death ?? 75;
      let runs = 0;
      let wickets = 0;

      for (let b = 0; b < 6; b++) {
        if (wickets >= 2) break; // 2 wickets max in Super Over
        const edge = (batRating - bowlRating) * 0.004;
        const r = rng();
        if (r < 0.14 - edge * 0.5) {
          wickets += 1;
        } else if (r < 0.34) {
          runs += 0;
        } else if (r < 0.62) {
          runs += 1;
        } else if (r < 0.72) {
          runs += 2;
        } else if (r < 0.87 + edge) {
          runs += 4;
        } else {
          runs += 6;
        }
      }
      return { runs, wickets };
    };

    const t1 = simSO(battingFirst, battingSecond);
    const t2 = simSO(battingSecond, battingFirst);
    if (t1.runs !== t2.runs || round === 5) {
      const winner =
        t1.runs > t2.runs
          ? battingFirst
          : t2.runs > t1.runs
          ? battingSecond
          : rng() < 0.5
          ? battingFirst
          : battingSecond;
      results.push({
        round,
        battingFirst,
        battingSecond,
        team1Runs: t1.runs,
        team1Wickets: t1.wickets,
        team2Runs: t2.runs,
        team2Wickets: t2.wickets,
        winner,
      });
      break;
    }

    results.push({
      round,
      battingFirst,
      battingSecond,
      team1Runs: t1.runs,
      team1Wickets: t1.wickets,
      team2Runs: t2.runs,
      team2Wickets: t2.wickets,
      winner: battingFirst,
    });
    round += 1;
  }

  return results;
}

function finalizeMatch(state: LiveMatchState): LiveMatchState {
  const inn1 = state.innings1;
  const inn2 = state.innings2!;
  state.isComplete = true;
  state.match.status = 'completed';
  state.match.innings1 = inn1;
  state.match.innings2 = inn2;

  let isSuperOver = false;
  let chasedSuccessfully = false;

  if (inn1.runs > inn2.runs) {
    state.match.winner = inn1.battingTeam;
    state.match.marginText = `${inn1.battingTeam} won by ${inn1.runs - inn2.runs} runs`;
  } else if (inn2.runs > inn1.runs) {
    state.match.winner = inn2.battingTeam;
    state.match.marginText = `${inn2.battingTeam} won by ${10 - inn2.wickets} wickets`;
    chasedSuccessfully = true;
  } else {
    isSuperOver = true;
    // Tied match -> automatic Super Over! (Side batting second bats first in Super Over)
    const superOvers = playSuperOver(
      inn2.battingTeam,
      inn1.battingTeam,
      state.rosters,
      state.playerMap,
      state.rng
    );
    const finalSO = superOvers[superOvers.length - 1];
    state.match.superOvers = superOvers;
    state.match.winner = finalSO.winner;
    state.match.marginText = `${finalSO.winner} won via Super Over (${superOvers.length > 1 ? `${superOvers.length}x ` : ''}SO)`;
  }

  const winner = state.match.winner as TeamCode;
  const loser =
    winner === inn1.battingTeam ? inn2.battingTeam : inn1.battingTeam;
  const loserXI = state.rosters[loser].startingXI
    .map((id) => state.playerMap[id])
    .filter(Boolean);

  const why = buildDetailedWhyLines({
    winner,
    loser,
    inn1,
    inn2,
    conditions: state.match.conditions,
    loserBowlingAlloc: computeOversWeightedBowling(loserXI),
    chasedSuccessfully,
    isSuperOver,
  });
  state.match.whySummary = why.summary;
  state.match.whyLines = why.lines;

  // Pick POTM based on match MVP points
  let bestPlayerId: string | undefined;
  let bestPts = -1;
  const scorePlayer = (pid: string, pts: number) => {
    if (pts > bestPts) {
      bestPts = pts;
      bestPlayerId = pid;
    }
  };

  for (const inn of [inn1, inn2]) {
    for (const b of Object.values(inn.batters)) {
      const pts = b.runs + b.fours * 1 + b.sixes * 2 + (b.runs >= 50 ? 10 : 0);
      scorePlayer(b.playerId, pts);
    }
    for (const bw of Object.values(inn.bowlers)) {
      const pts = bw.wickets * 25 + bw.dots * 1 + bw.maidens * 8;
      scorePlayer(bw.playerId, pts);
    }
  }
  state.match.potmPlayerId = bestPlayerId;
  return state;
}

/**
 * Advances the live match by 1 delivery.
 */
export function stepBall(state: LiveMatchState): LiveMatchState {
  if (state.isComplete) return state;

  evaluateSmartAIImpactSub(state);

  const inn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const overIdx = Math.floor(inn.legalBalls / 6);
  const phaseKey: 'powerplay' | 'middle' | 'death' =
    overIdx < 6 ? 'powerplay' : overIdx < 15 ? 'middle' : 'death';

  if (!inn.currentBowlerId) {
    inn.currentBowlerId = pickNextBowler(
      Object.keys(inn.bowlers),
      inn.bowlers,
      state.playerMap,
      inn.lastBowlerId,
      overIdx
    );
  }

  const striker = inn.strikerId ? state.playerMap[inn.strikerId] : undefined;
  const bowler = inn.currentBowlerId ? state.playerMap[inn.currentBowlerId] : undefined;

  if (!striker || !bowler || inn.wickets >= 10 || inn.legalBalls >= 120) {
    // Transition or finalize
    if (state.currentInnings === 1) {
      state.currentInnings = 2;
      state.target = inn.runs + 1;
      state.innings2 = initInnings(
        inn.bowlingTeam,
        inn.battingTeam,
        state.rosters,
        state.playerMap
      );
      state.winProbHome = computeWinProbability(state);
      return state;
    } else {
      return finalizeMatch(state);
    }
  }

  // 3-Layer Conditions + Ground Fingerprint + Phase Splits + Matchups + Momentum + Crunch Pressure
  const fingerprint = getVenueFingerprint(
    state.match.venue,
    state.match.homeTeam
  );
  const condMult = getConditionsMultipliers(
    state.match.conditions,
    state.currentInnings,
    fingerprint
  );
  const isSpin = isSpinnerStyle(bowler.bowlingStyle);

  const batXIPlayers = inn.battingOrder
    .map((id) => state.playerMap[id])
    .filter(Boolean);
  const bowlXIPlayers = Object.keys(inn.bowlers)
    .map((id) => state.playerMap[id])
    .filter(Boolean);

  const teamBatDepth = computeOrderWeightedBatting(batXIPlayers);
  const teamBowlAlloc = computeOversWeightedBowling(bowlXIPlayers);

  const strikerSplits = resolvePlayerPhaseSplits(striker);
  const bowlerSplits = resolvePlayerPhaseSplits(bowler);
  const batPhaseKey =
    phaseKey === 'powerplay'
      ? 'ppBat'
      : phaseKey === 'middle'
      ? 'midBat'
      : 'deathBat';
  const bowlPhaseKey =
    phaseKey === 'powerplay'
      ? 'ppBowl'
      : phaseKey === 'middle'
      ? 'midBowl'
      : 'deathBowl';

  const batSkill =
    (strikerSplits[batPhaseKey] * 0.8 +
      teamBatDepth.score * 0.2 +
      (state.formModifiers[striker.id] ?? 0)) *
    condMult.battingMult;
  const bowlSkill =
    (bowlerSplits[bowlPhaseKey] * 0.8 +
      teamBowlAlloc.score * 0.2 +
      (state.formModifiers[bowler.id] ?? 0) -
      (state.fatiguePenalties[bowler.id] ?? 0)) *
    (isSpin ? condMult.spinnerMult : condMult.seamerMult);

  const tactic = state.tactics[inn.battingTeam] ?? 'normal';
  const tacticMod = getTacticModifiers(tactic);

  const nonStriker = inn.nonStrikerId
    ? state.playerMap[inn.nonStrikerId]
    : undefined;
  const batterOrderIdx = Math.max(0, inn.battingOrder.indexOf(striker.id));
  const matchup = computeMatchupEdge(striker, nonStriker, bowler, batterOrderIdx);

  const batterStats = inn.batters[striker.id];
  const bowlerStats = inn.bowlers[bowler.id];
  const momentum = computeBatterMomentum(
    batterStats.balls,
    inn.partnershipRuns,
    phaseKey === 'death'
  );

  // Playoff / Crunch Pressure mitigated by Captaincy
  const captainId = state.rosters[inn.battingTeam].captainId;
  const captainRating = captainId
    ? state.playerMap[captainId]?.ratings.overall ?? 75
    : 75;
  const oversRemaining = (120 - inn.legalBalls) / 6;
  const reqRR =
    state.currentInnings === 2 && state.target !== null && oversRemaining > 0
      ? (state.target - inn.runs) / oversRemaining
      : null;
  const crunchVariance = computeCrunchPressure(
    state.match.stage,
    reqRR,
    oversRemaining,
    captainRating
  );

  const skillDiff = (batSkill - bowlSkill) / 100;
  const baseWicket =
    0.048 -
    skillDiff * 0.045 +
    tacticMod.wicketDelta +
    matchup.wicketDelta +
    crunchVariance * 0.25;
  const wicketProb = Math.max(
    0.018,
    Math.min(0.135, baseWicket * momentum.wicketMult)
  );
  const boundaryProb = Math.max(
    0.08,
    Math.min(
      0.38,
      (0.175 +
        skillDiff * 0.14 +
        tacticMod.scoringDelta * 1.4 +
        matchup.boundaryDelta +
        momentum.boundaryDelta) *
        condMult.boundaryMult
    )
  );
  const sixProb = boundaryProb * (0.32 + Math.max(0, skillDiff) * 0.2);
  const dotProb = Math.max(
    0.14,
    0.36 -
      skillDiff * 0.14 -
      tacticMod.scoringDelta +
      matchup.dotDelta +
      momentum.dotDelta
  );

  const roll = state.rng();
  let runs = 0;
  let extras = 0;
  let isWicket = false;
  let wicketType: BallEvent['wicketType'];
  let commentary = '';

  // Small wide/nb chance (3%)
  if (roll < 0.03) {
    extras = 1;
    inn.runs += 1;
    inn.extras += 1;
    inn.partnershipRuns += 1;
    bowlerStats.runsConceded += 1;
    commentary = `Wide ball from ${bowler.name}, 1 extra.`;
  } else {
    inn.legalBalls += 1;
    bowlerStats.fairDeliveries += 1;
    bowlerStats.balls += 1;
    batterStats.balls += 1;

    const r = state.rng();
    if (r < wicketProb) {
      isWicket = true;
      inn.wickets += 1;
      inn.partnershipRuns = 0;
      bowlerStats.wickets += 1;
      bowlerStats.dots += 1;
      batterStats.isOut = true;
      const types: Array<NonNullable<BallEvent['wicketType']>> = [
        'caught',
        'bowled',
        'lbw',
        'caught',
      ];
      wicketType = types[Math.floor(state.rng() * types.length)];
      batterStats.dismissalText = `${wicketType} b ${bowler.name}`;
      commentary = matchup.matchupNote
        ? `OUT! ${striker.name} ${wicketType} b ${bowler.name}! (${matchup.matchupNote})`
        : `OUT! ${striker.name} ${wicketType} b ${bowler.name}!`;
    } else if (r < wicketProb + sixProb) {
      runs = 6;
      batterStats.runs += 6;
      batterStats.sixes += 1;
      inn.runs += 6;
      inn.partnershipRuns += 6;
      bowlerStats.runsConceded += 6;
      commentary = `SIX! ${striker.name} launches ${bowler.name} over the ropes!`;
    } else if (r < wicketProb + boundaryProb) {
      runs = 4;
      batterStats.runs += 4;
      batterStats.fours += 1;
      inn.runs += 4;
      inn.partnershipRuns += 4;
      bowlerStats.runsConceded += 4;
      commentary = `FOUR! Crisp boundary by ${striker.name} off ${bowler.name}.`;
    } else if (r < wicketProb + boundaryProb + dotProb) {
      runs = 0;
      bowlerStats.dots += 1;
      commentary = matchup.matchupNote
        ? `Dot ball. ${matchup.matchupNote}.`
        : `Dot ball. Good length from ${bowler.name}.`;
    } else {
      runs = state.rng() < 0.78 ? 1 : 2;
      batterStats.runs += runs;
      inn.runs += runs;
      inn.partnershipRuns += runs;
      bowlerStats.runsConceded += runs;
      commentary = `${striker.name} works it for ${runs} run${runs > 1 ? 's' : ''}.`;
    }

    // Rotate strike on odd runs
    if (!isWicket && runs % 2 === 1) {
      [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
    }

    // Bring in next batter on wicket (max 11 batters may bat)
    if (isWicket) {
      const battersWhoBatted = Object.values(inn.batters).filter((b) => b.didBat).length;
      if (inn.wickets >= 10 || battersWhoBatted >= 11) {
        inn.allOut = inn.wickets >= 10;
        inn.strikerId = null;
      } else {
        const nextBatterId = inn.battingOrder.find(
          (id) => inn.batters[id] && !inn.batters[id].didBat
        );
        if (nextBatterId) {
          inn.batters[nextBatterId].didBat = true;
          inn.strikerId = nextBatterId;
        } else {
          inn.strikerId = null;
        }
      }
    }

    // End of over
    if (inn.legalBalls % 6 === 0) {
      bowlerStats.overs += 1;
      bowlerStats.balls = 0;
      inn.overByOverRuns.push(inn.runs);
      inn.lastBowlerId = inn.currentBowlerId;
      [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
      inn.currentBowlerId = pickNextBowler(
        Object.keys(inn.bowlers),
        inn.bowlers,
        state.playerMap,
        inn.lastBowlerId,
        Math.floor(inn.legalBalls / 6)
      );
    }
  }

  state.ballLog.push({
    innings: state.currentInnings,
    over: overIdx,
    ball: ((inn.legalBalls - 1) % 6) + 1,
    strikerId: striker.id,
    nonStrikerId: inn.nonStrikerId ?? '',
    bowlerId: bowler.id,
    runs,
    extras,
    isWicket,
    wicketType,
    commentary,
    totalScore: inn.runs,
    totalWickets: inn.wickets,
  });

  // Check innings end / chase complete
  const chaseComplete =
    state.currentInnings === 2 && state.target !== null && inn.runs >= state.target;
  const inningsDone =
    chaseComplete || inn.wickets >= 10 || inn.legalBalls >= 120 || !inn.strikerId;

  if (inningsDone) {
    if (inn.legalBalls % 6 !== 0) {
      inn.overByOverRuns.push(inn.runs);
    }
    if (inn.wickets >= 10) {
      inn.allOut = true;
    }
    if (state.currentInnings === 1) {
      state.currentInnings = 2;
      state.target = inn.runs + 1;
      state.innings2 = initInnings(
        inn.bowlingTeam,
        inn.battingTeam,
        state.rosters,
        state.playerMap
      );
    } else {
      return finalizeMatch(state);
    }
  }

  state.winProbHome = computeWinProbability(state);
  return state;
}

export function stepOver(state: LiveMatchState): LiveMatchState {
  if (state.isComplete) return state;
  const startInnings = state.currentInnings;
  const startInn = startInnings === 1 ? state.innings1 : state.innings2!;
  const startCompletedOvers = Math.floor(startInn.legalBalls / 6);

  let guard = 0;
  while (!state.isComplete && guard < 20) {
    guard++;
    stepBall(state);
    if (state.currentInnings !== startInnings) break;
    const currInn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
    if (Math.floor(currInn.legalBalls / 6) > startCompletedOvers) break;
  }
  return state;
}

export function simulateToMatchEnd(state: LiveMatchState): LiveMatchState {
  let guard = 0;
  while (!state.isComplete && guard < 400) {
    guard++;
    stepBall(state);
  }
  return state;
}

export function updateAccumulatorsFromMatch(
  accumulators: Record<string, PlayerSeasonAccumulator>,
  match: ScheduledMatch,
  playerMap: Record<string, PlayerSeason>
): Record<string, PlayerSeasonAccumulator> {
  const next = { ...accumulators };
  const inns = [match.innings1, match.innings2].filter((i): i is InningsState =>
    Boolean(i)
  );

  const ensureAcc = (pid: string, team: TeamCode) => {
    if (!next[pid]) {
      const p = playerMap[pid];
      next[pid] = {
        playerId: pid,
        playerKey: p?.playerKey ?? pid,
        name: p?.name ?? pid,
        franchiseCode: team,
        isOverseas: p?.isOverseas ?? false,
        matches: 0,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        wickets: 0,
        fairDeliveriesBowled: 0,
        runsConceded: 0,
        dots: 0,
        catches: 0,
        mvpPoints: 0,
        recentPerformances: [],
        consecutiveFastOvers: 0,
      };
    }
    return next[pid];
  };

  const matchPerf: Record<string, number> = {};

  for (const inn of inns) {
    for (const b of Object.values(inn.batters)) {
      const acc = ensureAcc(b.playerId, inn.battingTeam);
      acc.runs += b.runs;
      acc.ballsFaced += b.balls;
      acc.fours += b.fours;
      acc.sixes += b.sixes;
      const pts = b.runs * 0.5 + b.fours * 2.5 + b.sixes * 3.5;
      acc.mvpPoints += pts;
      matchPerf[b.playerId] = (matchPerf[b.playerId] ?? 0) + (b.runs >= 35 ? 2 : b.runs < 10 && b.didBat ? -1 : 0);
    }

    for (const bw of Object.values(inn.bowlers)) {
      const acc = ensureAcc(bw.playerId, inn.bowlingTeam);
      acc.wickets += bw.wickets;
      acc.fairDeliveriesBowled += bw.fairDeliveries;
      acc.runsConceded += bw.runsConceded;
      acc.dots += bw.dots;
      const pts = bw.wickets * 15 + bw.dots * 1;
      acc.mvpPoints += pts;
      matchPerf[bw.playerId] = (matchPerf[bw.playerId] ?? 0) + (bw.wickets >= 2 ? 2 : 0);

      // Light fast-bowler fatigue tracking
      const p = playerMap[bw.playerId];
      if (p?.bowlingStyle.includes('fast') && bw.fairDeliveries >= 24) {
        acc.consecutiveFastOvers = Math.min(6, acc.consecutiveFastOvers + 1);
      } else {
        acc.consecutiveFastOvers = Math.max(0, acc.consecutiveFastOvers - 1);
      }
    }
  }

  for (const [pid, delta] of Object.entries(matchPerf)) {
    if (next[pid]) {
      next[pid].matches += 1;
      next[pid].recentPerformances = [
        ...next[pid].recentPerformances.slice(-2),
        delta,
      ];
    }
  }

  return next;
}

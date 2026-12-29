import { ACTIVE_FRANCHISES, FRANCHISE_MAP } from '@/data/franchises';
import { PlayerSeason } from '@/types/player';
import {
  GroundFingerprint,
  InningsState,
  MatchConditions,
  MatchStage,
  MatchTactic,
} from '@/types/tournament';

/**
 * Deterministic PRNG (Mulberry32) so Campaign Seeds produce reproducible matches.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ResolvedBowlingCategory =
  | 'Pace'
  | 'Off-Spin'
  | 'Leg-Spin'
  | 'Left-Arm Spin'
  | 'None';

export function classifyBowlingStyle(
  bowlingStyle: string
): ResolvedBowlingCategory {
  if (!bowlingStyle || bowlingStyle === 'None') return 'None';
  if (bowlingStyle.includes('Off-break')) return 'Off-Spin';
  if (bowlingStyle.includes('Leg-break')) return 'Leg-Spin';
  if (
    bowlingStyle.includes('Slow left-arm') ||
    bowlingStyle.includes('Left-arm wrist-spin')
  ) {
    return 'Left-Arm Spin';
  }
  return 'Pace';
}

export function isSpinnerStyle(bowlingStyle: string): boolean {
  const cat = classifyBowlingStyle(bowlingStyle);
  return cat === 'Off-Spin' || cat === 'Leg-Spin' || cat === 'Left-Arm Spin';
}

export interface PhaseSplits {
  ppBat: number;
  midBat: number;
  deathBat: number;
  ppBowl: number;
  midBowl: number;
  deathBowl: number;
}

/**
 * Resolves phase-specific ratings (0-99) deterministically from player.phase
 * or derived from battingOrder, role, and bowlingStyle.
 */
export function resolvePlayerPhaseSplits(player: PlayerSeason): PhaseSplits {
  if (player.phase?.batting && player.phase?.bowling) {
    return {
      ppBat: player.phase.batting.powerplay,
      midBat: player.phase.batting.middle,
      deathBat: player.phase.batting.death,
      ppBowl: player.phase.bowling.powerplay,
      midBowl: player.phase.bowling.middle,
      deathBowl: player.phase.bowling.death,
    };
  }
  const bat = player.ratings.batting;
  const bowl = player.ratings.bowling;
  const clamp = (v: number) => Math.max(30, Math.min(99, Math.round(v)));
  const isSpin = isSpinnerStyle(player.bowlingStyle);

  return {
    ppBat: clamp(
      bat + (player.battingOrder === 'Opener' ? 5 : player.battingOrder === 'Finisher' ? -5 : 0)
    ),
    midBat: clamp(
      bat + (player.battingOrder === 'Middle' || player.battingOrder === 'Top' ? 3 : -1)
    ),
    deathBat: clamp(
      bat + (player.battingOrder === 'Finisher' ? 7 : player.battingOrder === 'Opener' ? -3 : 1)
    ),
    ppBowl: clamp(bowl + (isSpin ? -5 : 5)),
    midBowl: clamp(bowl + (isSpin ? 6 : -2)),
    deathBowl: clamp(bowl + (isSpin ? -6 : 5)),
  };
}

export interface MatchupEdgeResult {
  wicketDelta: number;
  boundaryDelta: number;
  dotDelta: number;
  matchupNote?: string;
}

/**
 * Batter vs. Bowler Style Matchups + Left-Right Combination Bonus:
 * - Left-Arm Spin & Leg-Spin vs RHB: +4% wicket pressure / -3% boundary chance
 * - Off-Spin vs LHB: +5% wicket pressure / -4% boundary chance
 * - Pace vs Tailenders (8-11) on deathBowl >= 82: +6% wicket pressure
 * - LHB + RHB at crease: -3% dot chance
 */
export function computeMatchupEdge(
  striker: PlayerSeason,
  nonStriker: PlayerSeason | undefined,
  bowler: PlayerSeason,
  batterOrderIndex: number
): MatchupEdgeResult {
  const bowlCat = classifyBowlingStyle(bowler.bowlingStyle);
  const splits = resolvePlayerPhaseSplits(bowler);

  let wicketDelta = 0;
  let boundaryDelta = 0;
  let dotDelta = 0;
  let matchupNote: string | undefined;

  if (
    (bowlCat === 'Left-Arm Spin' || bowlCat === 'Leg-Spin') &&
    striker.battingHand === 'RHB'
  ) {
    wicketDelta += 0.04;
    boundaryDelta -= 0.03;
    matchupNote = `Matchup edge: ${bowlCat.toLowerCase()} challenges the right-hander`;
  } else if (bowlCat === 'Off-Spin' && striker.battingHand === 'LHB') {
    wicketDelta += 0.05;
    boundaryDelta -= 0.04;
    matchupNote = 'Matchup edge: off-spin squeezes the left-hander';
  }

  if (
    bowlCat === 'Pace' &&
    batterOrderIndex >= 7 &&
    splits.deathBowl >= 82
  ) {
    wicketDelta += 0.06;
    matchupNote = `Death pace threat: ${bowler.name} targets the tail`;
  }

  if (nonStriker && striker.battingHand !== nonStriker.battingHand) {
    dotDelta -= 0.03;
  }

  return { wicketDelta, boundaryDelta, dotDelta, matchupNote };
}

export interface BatterMomentumResult {
  wicketMult: number; // e.g. 1.12 for +12% risk
  scoringDelta: number;
  boundaryDelta: number;
  dotDelta: number;
}

/**
 * Settled Batter & Partnership Momentum:
 * - 0-3 balls: +12% wicket risk, conservative boundary rate
 * - 10-24 balls: +4% scoring rate, -6% dismissal risk
 * - 25+ balls: +8% strike rate ceiling, -7% dismissal risk
 * - 50+ partnership: -4% bowler dot control
 */
export function computeBatterMomentum(
  ballsFaced: number,
  partnershipRuns: number,
  isDeathPhase: boolean
): BatterMomentumResult {
  let wicketMult = 1.0;
  let scoringDelta = 0;
  let boundaryDelta = 0;
  let dotDelta = 0;

  if (ballsFaced <= 3) {
    wicketMult = 1.12;
    boundaryDelta -= 0.025;
  } else if (ballsFaced >= 25) {
    wicketMult = 0.93;
    scoringDelta += isDeathPhase ? 0.095 : 0.08;
    boundaryDelta += isDeathPhase ? 0.05 : 0.035;
  } else if (ballsFaced >= 10) {
    wicketMult = 0.94;
    scoringDelta += 0.04;
    boundaryDelta += 0.02;
  }

  if (partnershipRuns >= 50) {
    dotDelta -= 0.04;
  }

  return { wicketMult, scoringDelta, boundaryDelta, dotDelta };
}

/**
 * Playoff & Crunch-Game Pressure (+8% wicket variance in knockouts or RRR > 11 in last 3 overs),
 * mitigated directly by Captaincy rating.
 */
export function computeCrunchPressure(
  stage: MatchStage,
  requiredRunRate: number | null,
  oversRemaining: number,
  captainRating: number
): number {
  const isPlayoff = stage !== 'league';
  const isTightChase =
    requiredRunRate !== null && requiredRunRate > 11 && oversRemaining <= 3;

  if (!isPlayoff && !isTightChase) return 0;

  const baseVariance = 0.08;
  const mitigation = Math.max(0, Math.min(0.065, ((captainRating - 60) / 39) * 0.065));
  return Math.max(0.015, baseVariance - mitigation);
}

/**
 * Order-Weighted Batting Strength (0-100) across all 11 batters.
 */
export function computeOrderWeightedBatting(xiPlayers: PlayerSeason[]): {
  score: number;
  top6Avg: number;
  depthAvg: number;
} {
  const weights = [1.4, 1.35, 1.3, 1.2, 1.1, 1.0, 0.7, 0.55, 0.4, 0.3, 0.25];
  let weightedSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < Math.min(11, xiPlayers.length); i++) {
    const p = xiPlayers[i];
    const w = weights[i] ?? 0.25;
    weightedSum += p.ratings.batting * w;
    totalWeight += w;
  }

  const top6 = xiPlayers.slice(0, 6);
  const tail = xiPlayers.slice(6, 11);
  const top6Avg =
    top6.length > 0
      ? top6.reduce((s, p) => s + p.ratings.batting, 0) / top6.length
      : 60;
  const depthAvg =
    tail.length > 0
      ? tail.reduce((s, p) => s + p.ratings.batting, 0) / tail.length
      : 45;

  const score = totalWeight > 0 ? weightedSum / totalWeight : 60;
  return {
    score: Math.max(30, Math.min(99, Number(score.toFixed(1)))),
    top6Avg: Number(top6Avg.toFixed(1)),
    depthAvg: Number(depthAvg.toFixed(1)),
  };
}

export interface OversAllocationResult {
  score: number;
  frontlineBowlersCount: number;
  partTimerOvers: number;
  allocation: Array<{
    playerId: string;
    name: string;
    overs: number;
    isFrontline: boolean;
  }>;
  thinAttackPenalty: number;
}

/**
 * Overs-Weighted Bowling Strength (0-100):
 * Allocates 20 overs across best available bowlers (max 4 overs each).
 */
export function computeOversWeightedBowling(
  xiPlayers: PlayerSeason[],
  extraOversQuotaById: Record<string, number> = {}
): OversAllocationResult {
  const ranked = [...xiPlayers].sort((a, b) => {
    const aFront = a.role === 'BOWL' || a.role === 'AR' ? 1 : 0;
    const bFront = b.role === 'BOWL' || b.role === 'AR' ? 1 : 0;
    if (aFront !== bFront) return bFront - aFront;
    return b.ratings.bowling - a.ratings.bowling;
  });

  const frontlineCount = ranked.filter(
    (p) => p.role === 'BOWL' || p.role === 'AR'
  ).length;

  let oversRemaining = 20;
  let weightedSum = 0;
  let partTimerOvers = 0;
  const allocation: OversAllocationResult['allocation'] = [];

  for (const p of ranked) {
    if (oversRemaining <= 0) break;
    const maxForPlayer = extraOversQuotaById[p.id] ?? 4;
    const assigned = Math.min(oversRemaining, maxForPlayer);
    if (assigned <= 0) continue;

    const isFrontline = p.role === 'BOWL' || p.role === 'AR';
    if (!isFrontline) {
      partTimerOvers += assigned;
    }

    const effectiveRating = isFrontline
      ? p.ratings.bowling
      : Math.max(25, p.ratings.bowling - 8);

    weightedSum += effectiveRating * assigned;
    oversRemaining -= assigned;
    allocation.push({
      playerId: p.id,
      name: p.name,
      overs: assigned,
      isFrontline,
    });
  }

  const thinAttackPenalty =
    partTimerOvers > 0 ? Math.min(12, partTimerOvers * 1.5) : 0;
  const rawScore = weightedSum / 20 - thinAttackPenalty * 0.4;

  return {
    score: Math.max(25, Math.min(99, Number(rawScore.toFixed(1)))),
    frontlineBowlersCount: frontlineCount,
    partTimerOvers,
    allocation,
    thinAttackPenalty,
  };
}

export function getVenueFingerprint(venueName: string, homeTeam: string): GroundFingerprint {
  const byVenue = ACTIVE_FRANCHISES.find((f) => f.homeVenue === venueName);
  if (byVenue?.fingerprint) return byVenue.fingerprint;
  const byTeam = FRANCHISE_MAP[homeTeam as keyof typeof FRANCHISE_MAP];
  if (byTeam?.fingerprint) return byTeam.fingerprint;
  return {
    parScore: 176,
    boundaryMult: 1.0,
    paceBoost: 1,
    spinBoost: 1,
    dewLikelihood: 0.55,
  };
}

export interface ConditionsMultipliers {
  battingMult: number;
  seamerMult: number;
  spinnerMult: number;
  boundaryMult: number;
  dewActive: boolean;
}

/**
 * Three-Layer Conditions Multiplier + Ground Fingerprint:
 * - Pitch: Green seamer, Dry turner, Flat deck, Balanced
 * - Weather: Overcast, Hot & dry, Clear
 * - Time / Dew (2nd Innings only): Night (Dew) -> Chasing Bat +6%, 2nd-Inn Spin -8%
 */
export function getConditionsMultipliers(
  conditions: MatchConditions | undefined,
  inningsNumber: 1 | 2,
  fingerprint?: GroundFingerprint
): ConditionsMultipliers {
  let batPct = 0;
  let seamPct = fingerprint?.paceBoost ?? 0;
  let spinPct = fingerprint?.spinBoost ?? 0;

  if (fingerprint) {
    // Shift batting baseline by parScore relative to 175
    batPct += (fingerprint.parScore - 175) * 0.32;
  }

  const pitch = conditions?.pitch ?? 'Balanced';
  if (pitch === 'Green seamer') {
    seamPct += 8;
    spinPct -= 4;
    batPct -= 5;
  } else if (pitch === 'Dry turner') {
    spinPct += 10;
    seamPct -= 3;
    batPct -= 6;
  } else if (pitch === 'Flat deck') {
    batPct += 8;
    seamPct -= 5;
    spinPct -= 5;
  }

  const weather = conditions?.weather ?? 'Clear';
  if (weather === 'Overcast') {
    seamPct += 6;
  } else if (weather === 'Hot & dry') {
    spinPct += 5;
  }

  const isNight = (conditions?.timeSlot ?? 'Day').includes('Night');
  const dewActive = inningsNumber === 2 && isNight;
  if (dewActive) {
    batPct += 6;
    spinPct -= 8;
  }

  return {
    battingMult: 1 + batPct / 100,
    seamerMult: 1 + seamPct / 100,
    spinnerMult: 1 + spinPct / 100,
    boundaryMult: fingerprint?.boundaryMult ?? 1.0,
    dewActive,
  };
}

export function getTacticModifiers(tactic: MatchTactic): {
  scoringDelta: number;
  wicketDelta: number;
} {
  switch (tactic) {
    case 'attacking':
      return { scoringDelta: 0.065, wicketDelta: 0.02 };
    case 'defensive':
      return { scoringDelta: -0.055, wicketDelta: -0.014 };
    case 'normal':
    default:
      return { scoringDelta: 0, wicketDelta: 0 };
  }
}

function getPhaseRuns(inn: InningsState, startOver: number, endOver: number): number {
  const prev = startOver > 0 ? inn.overByOverRuns[startOver - 1] ?? 0 : 0;
  const idx = Math.min(endOver - 1, inn.overByOverRuns.length - 1);
  if (idx < startOver) return 0;
  const curr = inn.overByOverRuns[idx] ?? inn.runs;
  return Math.max(0, curr - prev);
}

/**
 * Generates 2-3 crisp, data-backed lines explaining Why You Won/Lost.
 */
export function buildDetailedWhyLines(params: {
  winner: string;
  loser: string;
  inn1: InningsState;
  inn2: InningsState;
  conditions?: MatchConditions;
  loserBowlingAlloc: OversAllocationResult;
  chasedSuccessfully: boolean;
  isSuperOver: boolean;
}): { summary: string; lines: string[] } {
  const {
    winner,
    loser,
    inn1,
    inn2,
    conditions,
    loserBowlingAlloc,
    chasedSuccessfully,
    isSuperOver,
  } = params;

  const winInn = inn1.battingTeam === winner ? inn1 : inn2;
  const loseInn = inn1.battingTeam === loser ? inn1 : inn2;

  const ppDiff = getPhaseRuns(winInn, 0, 6) - getPhaseRuns(loseInn, 0, 6);
  const midDiff = getPhaseRuns(winInn, 6, 15) - getPhaseRuns(loseInn, 6, 15);
  const deathDiff = getPhaseRuns(winInn, 15, 20) - getPhaseRuns(loseInn, 15, 20);

  let bestPhase = 'Powerplay';
  let bestDiff = ppDiff;
  if (midDiff > bestDiff) {
    bestPhase = 'Middle Overs (7–15)';
    bestDiff = midDiff;
  }
  if (deathDiff > bestDiff) {
    bestPhase = 'Death Overs (16–20)';
    bestDiff = deathDiff;
  }

  const line1 = `Phase Edge: ${winner} dominated the ${bestPhase} (${
    bestDiff >= 0 ? `+${bestDiff}` : bestDiff
  } net runs vs ${loser}).`;

  const isNight = (conditions?.timeSlot ?? '').includes('Night');
  const line2 =
    chasedSuccessfully && isNight
      ? `Conditions: Night dew gave chasing batters +6% and cut ${loser}'s spinner grip late.`
      : `Conditions: ${conditions?.pitch ?? 'Balanced'} pitch under ${
          conditions?.weather ?? 'Clear'
        } skies shaped scoring.`;

  let line3 = '';
  if (isSuperOver) {
    line3 = `Turning Point: ${winner} held nerve in the Super Over after scores finished level.`;
  } else if (loserBowlingAlloc.partTimerOvers > 0) {
    line3 = `Turning Point: ${loser} had to bowl ${loserBowlingAlloc.partTimerOvers} part-timer overs.`;
  } else {
    const topScorer = Object.values(winInn.batters).sort(
      (a, b) => b.runs - a.runs
    )[0];
    line3 = topScorer
      ? `Turning Point: ${topScorer.name}'s ${topScorer.runs} (${topScorer.balls}) anchored ${winner}.`
      : `${winner}'s balanced bowling attack sealed the result.`;
  }

  return {
    summary: isSuperOver
      ? `${winner} won a dramatic Super Over thriller.`
      : line1,
    lines: [line1, line2, line3],
  };
}
